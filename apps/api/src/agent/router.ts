import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@twiggy/database';
import { CommerceError, extractBearerToken } from '@twiggy/shared';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { createConfiguredLLMProvider } from './llm-provider.js';
import { runGenieTurn } from './genie-agent.js';

export const chatRouter = Router();

function getLlmOverrides(req: AuthenticatedRequest) {
  const apiKeyHeader = req.headers['x-llm-api-key'];
  const providerHeader = req.headers['x-llm-provider'];
  const modelHeader = req.headers['x-llm-model'];
  const apiKey = typeof apiKeyHeader === 'string' && apiKeyHeader.trim() ? apiKeyHeader.trim() : undefined;
  const provider = typeof providerHeader === 'string' && providerHeader.trim() ? providerHeader.trim() : undefined;
  const model = typeof modelHeader === 'string' && modelHeader.trim() ? modelHeader.trim() : undefined;
  if (!apiKey && !provider && !model) return undefined;
  return { apiKey, provider, model };
}

chatRouter.get('/agent/status', (_req, res) => {
  const provider = (process.env.LLM_PROVIDER ?? 'gemini').toLowerCase();
  const serverConfigured =
    provider === 'openai' || provider === 'openai-compatible'
      ? Boolean(process.env.OPENAI_API_KEY?.trim())
      : Boolean(process.env.GEMINI_API_KEY?.trim());
  res.json({
    serverConfigured,
    defaultProvider: provider,
    defaultModel:
      provider === 'openai' || provider === 'openai-compatible'
        ? process.env.OPENAI_MODEL ?? 'gpt-4o-mini'
        : process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  });
});

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  conversationId: z.string().optional(),
});

chatRouter.get('/conversations', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const conversations = await prisma.conversation.findMany({
      where: { userId: req.authUser!.userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, createdAt: true },
        },
      },
    });
    res.json({
      conversations: conversations.map((c) => ({
        id: c.id,
        title: c.title,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
        lastMessage: c.messages[0]?.content ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

chatRouter.get('/conversations/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const conv = await prisma.conversation.findFirst({
      where: {
        id: String(req.params.id),
        userId: req.authUser!.userId,
      },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!conv) {
      throw new CommerceError('CONVERSATION_NOT_FOUND', 'Conversation not found', 404);
    }
    res.json({
      id: conv.id,
      title: conv.title,
      messages: conv.messages.map((m) => ({
        id: m.id,
        role: m.role.toLowerCase(),
        content: m.content,
        toolCalls: m.toolCalls ?? [],
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

chatRouter.delete('/conversations/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const deleted = await prisma.conversation.deleteMany({
      where: {
        id: String(req.params.id),
        userId: req.authUser!.userId,
      },
    });
    if (deleted.count === 0) {
      throw new CommerceError('CONVERSATION_NOT_FOUND', 'Conversation not found', 404);
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

chatRouter.post('/chat', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = ChatRequestSchema.parse(req.body);
    const bearerToken = extractBearerToken(req.headers.authorization) ?? undefined;
    const overrides = getLlmOverrides(req);
    const llmProvider = overrides ? createConfiguredLLMProvider(overrides) : undefined;
    const result = await runGenieTurn({
      userId: req.authUser!.userId,
      message: input.message,
      conversationId: input.conversationId,
      bearerToken,
      llmProvider,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

chatRouter.post('/chat/stream', requireAuth, async (req: AuthenticatedRequest, res) => {
  let input: z.infer<typeof ChatRequestSchema>;
  try {
    input = ChatRequestSchema.parse(req.body);
  } catch (err) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: err instanceof Error ? err.message : 'Invalid chat payload',
      },
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const writeEvent = (eventName: string, data: unknown) => {
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const bearerToken = extractBearerToken(req.headers.authorization) ?? undefined;
    const overrides = getLlmOverrides(req);
    const llmProvider = overrides ? createConfiguredLLMProvider(overrides) : undefined;
    await runGenieTurn({
      userId: req.authUser!.userId,
      message: input.message,
      conversationId: input.conversationId,
      bearerToken,
      llmProvider,
      onEvent: (event) => {
        writeEvent(event.type, event);
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to process Genie chat turn';
    writeEvent('error', {
      code: err instanceof CommerceError ? err.code : 'AGENT_ERROR',
      message,
    });
  } finally {
    res.end();
  }
});
