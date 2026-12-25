import { FunctionDeclaration, GoogleGenAI } from '@google/genai';

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface AgentMessage {
  role: 'user' | 'assistant' | 'tool';
  content?: string;
  toolCalls?: Array<{
    id: string;
    name: string;
    args: Record<string, unknown>;
  }>;
  toolResult?: {
    id: string;
    name: string;
    result: Record<string, unknown>;
  };
}

export interface LLMTurnResponse {
  text: string;
  toolCalls: Array<{
    id: string;
    name: string;
    args: Record<string, unknown>;
  }>;
  usage: {
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  };
  model: string;
}

export interface LLMProvider {
  readonly name: string;
  generateTurn(params: {
    systemPrompt: string;
    messages: AgentMessage[];
    tools: ToolDefinition[];
  }): Promise<LLMTurnResponse>;
}

function stripUnsupportedJsonSchemaKeys(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(stripUnsupportedJsonSchemaKeys);
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (key === '$schema' || key === 'additionalProperties') continue;
      out[key] = stripUnsupportedJsonSchemaKeys(value);
    }
    return out;
  }
  return node;
}

function estimateGeminiCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const isPro = model.toLowerCase().includes('pro');
  const inputRatePer1M = isPro ? 1.25 : 0.15;
  const outputRatePer1M = isPro ? 5.0 : 0.6;
  const cost =
    (inputTokens / 1_000_000) * inputRatePer1M +
    (outputTokens / 1_000_000) * outputRatePer1M;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

export class GeminiLLMProvider implements LLMProvider {
  public readonly name = 'gemini';
  private readonly client: GoogleGenAI;
  private readonly model: string;

  constructor(apiKey?: string, model?: string) {
    const key = apiKey ?? process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error(
        'GEMINI_API_KEY is not configured. Set GEMINI_API_KEY in .env to run the Gemini AI agent.',
      );
    }
    this.client = new GoogleGenAI({ apiKey: key });
    this.model = model ?? process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
  }

  async generateTurn(params: {
    systemPrompt: string;
    messages: AgentMessage[];
    tools: ToolDefinition[];
  }): Promise<LLMTurnResponse> {
    const functionDeclarations: FunctionDeclaration[] = params.tools.map((t) => ({
      name: t.name,
      description: t.description,
      parametersJsonSchema: stripUnsupportedJsonSchemaKeys(t.inputSchema),
    }));

    const contents = params.messages.map((msg) => {
      if (msg.role === 'user') {
        return {
          role: 'user',
          parts: [{ text: msg.content ?? '' }],
        };
      }
      if (msg.role === 'assistant') {
        const parts: Array<Record<string, unknown>> = [];
        if (msg.content) {
          parts.push({ text: msg.content });
        }
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          for (const tc of msg.toolCalls) {
            parts.push({
              functionCall: {
                name: tc.name,
                args: tc.args,
              },
            });
          }
        }
        return { role: 'model', parts };
      }
      // tool response
      return {
        role: 'user',
        parts: [
          {
            functionResponse: {
              name: msg.toolResult!.name,
              response: msg.toolResult!.result,
            },
          },
        ],
      };
    });

    const response = await this.client.models.generateContent({
      model: this.model,
      contents,
      config: {
        systemInstruction: params.systemPrompt,
        temperature: 0.2,
        tools: [{ functionDeclarations }],
      },
    });

    const toolCalls = (response.functionCalls ?? []).map((fc, idx) => ({
      id: fc.id ?? `call_${Date.now()}_${idx}`,
      name: fc.name ?? 'unknown_tool',
      args: (fc.args ?? {}) as Record<string, unknown>,
    }));

    const inputTokens = response.usageMetadata?.promptTokenCount ?? 0;
    const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;

    return {
      text: response.text ?? '',
      toolCalls,
      usage: {
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateGeminiCostUsd(
          this.model,
          inputTokens,
          outputTokens,
        ),
      },
      model: this.model,
    };
  }
}

export class OpenAICompatibleLLMProvider implements LLMProvider {
  public readonly name = 'openai-compatible';
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(options?: { apiKey?: string; baseUrl?: string; model?: string }) {
    const key = options?.apiKey ?? process.env.OPENAI_API_KEY;
    if (!key) {
      throw new Error('OPENAI_API_KEY is required when LLM_PROVIDER=openai');
    }
    this.apiKey = key;
    this.baseUrl = (
      options?.baseUrl ??
      process.env.OPENAI_BASE_URL ??
      'https://api.openai.com/v1'
    ).replace(/\/$/, '');
    this.model = options?.model ?? process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
  }

  async generateTurn(params: {
    systemPrompt: string;
    messages: AgentMessage[];
    tools: ToolDefinition[];
  }): Promise<LLMTurnResponse> {
    const openAiMessages: Array<Record<string, unknown>> = [
      { role: 'system', content: params.systemPrompt },
    ];

    for (const msg of params.messages) {
      if (msg.role === 'user') {
        openAiMessages.push({ role: 'user', content: msg.content ?? '' });
      } else if (msg.role === 'assistant') {
        openAiMessages.push({
          role: 'assistant',
          content: msg.content ?? null,
          ...(msg.toolCalls && msg.toolCalls.length > 0
            ? {
                tool_calls: msg.toolCalls.map((tc) => ({
                  id: tc.id,
                  type: 'function',
                  function: {
                    name: tc.name,
                    arguments: JSON.stringify(tc.args),
                  },
                })),
              }
            : {}),
        });
      } else if (msg.role === 'tool' && msg.toolResult) {
        openAiMessages.push({
          role: 'tool',
          tool_call_id: msg.toolResult.id,
          content: JSON.stringify(msg.toolResult.result),
        });
      }
    }

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        messages: openAiMessages,
        tools: params.tools.map((t) => ({
          type: 'function',
          function: {
            name: t.name,
            description: t.description,
            parameters: t.inputSchema,
          },
        })),
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`OpenAI-compatible API error (${res.status}): ${errBody}`);
    }

    const data = (await res.json()) as {
      choices: Array<{
        message: {
          content?: string | null;
          tool_calls?: Array<{
            id: string;
            function: { name: string; arguments: string };
          }>;
        };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const choice = data.choices[0]?.message;
    const toolCalls = (choice?.tool_calls ?? []).map((tc) => ({
      id: tc.id,
      name: tc.function.name,
      args: JSON.parse(tc.function.arguments || '{}') as Record<string, unknown>,
    }));

    const inputTokens = data.usage?.prompt_tokens ?? 0;
    const outputTokens = data.usage?.completion_tokens ?? 0;

    return {
      text: choice?.content ?? '',
      toolCalls,
      usage: {
        inputTokens,
        outputTokens,
        estimatedCostUsd:
          Math.round(
            ((inputTokens * 0.15 + outputTokens * 0.6) / 1_000_000) * 1_000_000,
          ) / 1_000_000,
      },
      model: this.model,
    };
  }
}

export interface LLMProviderOverrides {
  provider?: string;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}

export function createConfiguredLLMProvider(
  overrides?: LLMProviderOverrides,
): LLMProvider {
  const provider = (
    overrides?.provider ??
    process.env.LLM_PROVIDER ??
    'gemini'
  ).toLowerCase();
  if (provider === 'openai' || provider === 'openai-compatible') {
    return new OpenAICompatibleLLMProvider({
      apiKey: overrides?.apiKey,
      baseUrl: overrides?.baseUrl,
      model: overrides?.model,
    });
  }
  return new GeminiLLMProvider(overrides?.apiKey, overrides?.model);
}
