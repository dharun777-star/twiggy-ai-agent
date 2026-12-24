import { prisma } from '@twiggy/database';
import { getUserContext } from '@twiggy/shared';
import {
  AgentMessage,
  createConfiguredLLMProvider,
  LLMProvider,
} from './llm-provider.js';
import { createMcpToolSession } from './mcp-bridge.js';
import { buildGenieSystemPrompt } from './system-prompt.js';

export interface ToolTraceEntry {
  id: string;
  name: string;
  label: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
  result: Record<string, unknown>;
  durationMs: number;
}

export type GenieStreamEvent =
  | { type: 'conversation'; conversationId: string; title: string }
  | { type: 'status'; text: string }
  | { type: 'tool_start'; id: string; name: string; label: string; args: Record<string, unknown> }
  | {
      type: 'tool_result';
      id: string;
      name: string;
      label: string;
      ok: boolean;
      summary: string;
      data: Record<string, unknown>;
    }
  | { type: 'cart_updated'; cart: Record<string, unknown> }
  | { type: 'preview'; preview: Record<string, unknown> }
  | { type: 'order'; order: Record<string, unknown> }
  | { type: 'delta'; text: string }
  | {
      type: 'done';
      messageId: string;
      conversationId: string;
      content: string;
      toolCalls: ToolTraceEntry[];
      usage: {
        inputTokens: number;
        outputTokens: number;
        estimatedCostUsd: number;
        model: string;
      };
    };

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: 'Searching restaurants & checking safety constraints',
  get_menu: 'Retrieving menu & filtering allergens/diet',
  add_to_cart: 'Validating & adding item to cart',
  view_cart: 'Checking current cart & delivery ETA',
  preview_order: 'Previewing order & generating confirmation ID',
  place_order: 'Placing order atomically',
  track_order: 'Tracking live order status',
  cancel_order: 'Checking cancellation eligibility',
};

function summarizeToolResult(
  name: string,
  ok: boolean,
  data: Record<string, unknown>,
): string {
  if (!ok) {
    return typeof data.message === 'string'
      ? data.message
      : 'Tool check blocked this action';
  }
  switch (name) {
    case 'search_restaurants': {
      const count = typeof data.totalFound === 'number' ? data.totalFound : 0;
      return `Found ${count} safe restaurant option(s) in ${String(data.city ?? 'your city')}`;
    }
    case 'get_menu': {
      const dishes = Array.isArray(data.dishes) ? data.dishes.length : 0;
      const rest = (data.restaurant as Record<string, unknown> | undefined)?.name;
      return `Loaded ${dishes} compatible dish(es) from ${String(rest ?? 'restaurant')}`;
    }
    case 'add_to_cart': {
      const itemCount = typeof data.itemCount === 'number' ? data.itemCount : 0;
      const total = typeof data.totalRupees === 'number' ? data.totalRupees : 0;
      return `Cart updated: ${itemCount} item(s), total ₹${total}`;
    }
    case 'view_cart': {
      const itemCount = typeof data.itemCount === 'number' ? data.itemCount : 0;
      return itemCount > 0
        ? `${itemCount} item(s) in cart, total ₹${String(data.totalRupees ?? 0)}`
        : 'Cart is currently empty';
    }
    case 'preview_order': {
      return `Preview ready (total ₹${String(data.totalRupees ?? 0)}, ETA ${String(data.estimatedEtaMinutes ?? '?')} min)`;
    }
    case 'place_order': {
      return `Order ${String(data.orderNumber ?? '')} placed!`;
    }
    case 'track_order': {
      return `Order ${String(data.orderNumber ?? '')} is ${String(data.status ?? '')}`;
    }
    case 'cancel_order': {
      return `Order ${String(data.orderNumber ?? '')} cancelled`;
    }
    default:
      return 'Completed';
  }
}

export async function runGenieTurn(params: {
  userId: string;
  message: string;
  conversationId?: string;
  bearerToken?: string;
  llmProvider?: LLMProvider;
  onEvent?: (event: GenieStreamEvent) => void;
}) {
  const userCtx = await getUserContext(params.userId);
  const llm = params.llmProvider ?? createConfiguredLLMProvider();

  let conversation = params.conversationId
    ? await prisma.conversation.findFirst({
        where: { id: params.conversationId, userId: params.userId },
      })
    : null;

  if (!conversation) {
    const title =
      params.message.trim().slice(0, 48) +
      (params.message.trim().length > 48 ? '...' : '');
    conversation = await prisma.conversation.create({
      data: {
        userId: params.userId,
        title: title || 'New Genie Chat',
      },
    });
  }

  params.onEvent?.({
    type: 'conversation',
    conversationId: conversation.id,
    title: conversation.title,
  });

  // Load recent history before saving new user message
  const priorMessages = await prisma.message.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: 'asc' },
    take: 24,
  });

  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: 'USER',
      content: params.message,
    },
  });

  const agentHistory: AgentMessage[] = priorMessages
    .filter((m) => m.role === 'USER' || m.role === 'ASSISTANT')
    .map((m) => ({
      role: m.role === 'USER' ? 'user' : 'assistant',
      content: m.content,
    }));

  agentHistory.push({ role: 'user', content: params.message });

  const systemPrompt = buildGenieSystemPrompt(userCtx);
  const mcpSession = await createMcpToolSession(
    params.userId,
    params.bearerToken,
  );

  const toolTraces: ToolTraceEntry[] = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;
  let finalModel = '';
  let finalText = '';

  try {
    const tools = await mcpSession.listTools();
    const MAX_TOOL_STEPS = 10;

    for (let step = 0; step < MAX_TOOL_STEPS; step++) {
      params.onEvent?.({
        type: 'status',
        text: step === 0 ? 'Genie is thinking...' : 'Analyzing tool results...',
      });

      const turn = await llm.generateTurn({
        systemPrompt,
        messages: agentHistory,
        tools,
      });

      totalInputTokens += turn.usage.inputTokens;
      totalOutputTokens += turn.usage.outputTokens;
      totalCostUsd += turn.usage.estimatedCostUsd;
      finalModel = turn.model;

      if (turn.toolCalls.length === 0) {
        finalText = turn.text;
        break;
      }

      agentHistory.push({
        role: 'assistant',
        content: turn.text || undefined,
        toolCalls: turn.toolCalls,
      });

      for (const tc of turn.toolCalls) {
        const label = TOOL_LABELS[tc.name] ?? `Running ${tc.name}`;
        params.onEvent?.({
          type: 'tool_start',
          id: tc.id,
          name: tc.name,
          label,
          args: tc.args,
        });

        const started = Date.now();
        const result = await mcpSession.callTool(tc.name, tc.args);
        const durationMs = Date.now() - started;
        const ok = !result.isError && result.data.error !== true;
        const summary = summarizeToolResult(tc.name, ok, result.data);

        const trace: ToolTraceEntry = {
          id: tc.id,
          name: tc.name,
          label,
          args: tc.args,
          ok,
          summary,
          result: result.data,
          durationMs,
        };
        toolTraces.push(trace);

        params.onEvent?.({
          type: 'tool_result',
          id: tc.id,
          name: tc.name,
          label,
          ok,
          summary,
          data: result.data,
        });

        if (ok && (tc.name === 'add_to_cart' || tc.name === 'view_cart')) {
          params.onEvent?.({ type: 'cart_updated', cart: result.data });
        } else if (ok && tc.name === 'preview_order') {
          params.onEvent?.({ type: 'preview', preview: result.data });
        } else if (
          ok &&
          (tc.name === 'place_order' || tc.name === 'cancel_order')
        ) {
          params.onEvent?.({ type: 'order', order: result.data });
          // Also refresh cart after place_order clears it
          if (tc.name === 'place_order') {
            const cartRes = await mcpSession.callTool('view_cart', {});
            if (!cartRes.isError) {
              params.onEvent?.({ type: 'cart_updated', cart: cartRes.data });
            }
          }
        }

        agentHistory.push({
          role: 'tool',
          toolResult: {
            id: tc.id,
            name: tc.name,
            result: result.data,
          },
        });
      }
    }

    if (!finalText) {
      finalText =
        'I have processed the available tool checks. Please let me know how you would like to proceed.';
    }

    // Stream response in readable chunks for smooth SSE typing feel
    const chunkSize = 24;
    for (let i = 0; i < finalText.length; i += chunkSize) {
      params.onEvent?.({
        type: 'delta',
        text: finalText.slice(i, i + chunkSize),
      });
    }

    const savedAssistantMsg = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'ASSISTANT',
        content: finalText,
        toolCalls: toolTraces as unknown as object,
      },
    });

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    });

    const usage = {
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      estimatedCostUsd: Math.round(totalCostUsd * 1_000_000) / 1_000_000,
      model: finalModel,
    };

    params.onEvent?.({
      type: 'done',
      messageId: savedAssistantMsg.id,
      conversationId: conversation.id,
      content: finalText,
      toolCalls: toolTraces,
      usage,
    });

    return {
      conversationId: conversation.id,
      messageId: savedAssistantMsg.id,
      content: finalText,
      toolCalls: toolTraces,
      usage,
    };
  } finally {
    await mcpSession.close();
  }
}
