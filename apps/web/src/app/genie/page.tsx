'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  KeyRound,
  Loader2,
  MessageSquarePlus,
  Package,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { API_BASE_URL, api } from '@/lib/api';
import { getStoredLlmConfig, type StoredLlmConfig } from '@/lib/ai-key';
import { useAuth } from '@/lib/auth-context';
import { AiKeyCard } from '@/components/AiKeyCard';
import { CartPanel } from '@/components/CartPanel';
import type {
  CartData,
  ChatMessageData,
  ConversationSummary,
  OrderData,
  OrderPreviewData,
  ToolTraceData,
} from '@/lib/types';

const SUGGESTED_PROMPTS = [
  "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian.",
  'Find top-rated South Indian restaurants near me.',
  'Get me a light Jain-friendly meal under ₹350.',
  'Show my current cart and preview the order.',
];

export default function GenieDashboardPage() {
  const router = useRouter();
  const { token, user, loading, refreshCart, setCartDirect } = useAuth();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>(
    undefined,
  );
  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [liveTraces, setLiveTraces] = useState<ToolTraceData[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [latestPreview, setLatestPreview] = useState<OrderPreviewData | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [serverAiConfigured, setServerAiConfigured] = useState(true);
  const [storedLlmConfig, setStoredLlmConfig] = useState<StoredLlmConfig | null>(null);
  const [showKeyPanel, setShowKeyPanel] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.listConversations(token);
      setConversations(res.conversations);
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    setStoredLlmConfig(getStoredLlmConfig());
    fetch(`${API_BASE_URL}/api/agent/status`)
      .then((r) => r.json())
      .then((d) => {
        if (typeof d?.serverConfigured === 'boolean') {
          setServerAiConfigured(d.serverConfigured);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!loading && !token) {
      router.replace('/auth');
      return;
    }
    if (token) {
      loadConversations();
    }
  }, [loading, token, router, loadConversations]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, liveTraces, streamingText, statusText]);

  async function selectConversation(id: string) {
    if (!token) return;
    setChatError(null);
    setActiveConversationId(id);
    setLatestPreview(null);
    try {
      const conv = await api.getConversation(token, id);
      setMessages(
        conv.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          toolCalls: Array.isArray(m.toolCalls)
            ? (m.toolCalls as ToolTraceData[])
            : [],
          createdAt: m.createdAt,
        })),
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to load chat');
    }
  }

  function startNewChat() {
    setActiveConversationId(undefined);
    setMessages([]);
    setLatestPreview(null);
    setChatError(null);
    setLiveTraces([]);
    setStreamingText('');
  }

  async function sendMessage(textToSend?: string) {
    const prompt = (textToSend ?? input).trim();
    if (!prompt || !token || streaming) return;

    setInput('');
    setChatError(null);
    setStreaming(true);
    setStatusText('Genie is thinking...');
    setLiveTraces([]);
    setStreamingText('');

    const optimisticUserMsg: ChatMessageData = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    let pendingPreview: OrderPreviewData | null = null;
    let pendingOrder: OrderData | null = null;
    let resolvedConvId = activeConversationId;

    try {
      const llm = getStoredLlmConfig();
      const res = await fetch(`${API_BASE_URL}/api/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(llm
            ? {
                'X-LLM-Api-Key': llm.apiKey,
                'X-LLM-Provider': llm.provider,
                'X-LLM-Model': llm.model,
              }
            : {}),
        },
        body: JSON.stringify({
          message: prompt,
          conversationId: activeConversationId,
        }),
      });

      if (!res.ok || !res.body) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson?.error?.message ?? `Chat stream failed (${res.status})`,
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';

        for (const chunk of chunks) {
          const lines = chunk.split('\n');
          let eventType = 'message';
          let dataRaw = '';
          for (const line of lines) {
            if (line.startsWith('event: ')) {
              eventType = line.slice(7).trim();
            } else if (line.startsWith('data: ')) {
              dataRaw += line.slice(6);
            }
          }
          if (!dataRaw) continue;
          const payload = JSON.parse(dataRaw);

          if (eventType === 'conversation') {
            resolvedConvId = payload.conversationId;
            setActiveConversationId(payload.conversationId);
          } else if (eventType === 'status') {
            setStatusText(payload.text);
          } else if (eventType === 'tool_start') {
            setLiveTraces((prev) => [
              ...prev,
              {
                id: payload.id,
                name: payload.name,
                label: payload.label,
                args: payload.args ?? {},
                ok: true,
                summary: 'Running...',
                status: 'running',
              },
            ]);
          } else if (eventType === 'tool_result') {
            setLiveTraces((prev) =>
              prev.map((t) =>
                t.id === payload.id
                  ? {
                      ...t,
                      ok: Boolean(payload.ok),
                      summary: payload.summary,
                      result: payload.data,
                      status: 'done',
                    }
                  : t,
              ),
            );
          } else if (eventType === 'cart_updated') {
            setCartDirect(payload.cart as CartData);
          } else if (eventType === 'preview') {
            pendingPreview = payload.preview as OrderPreviewData;
            setLatestPreview(pendingPreview);
          } else if (eventType === 'order') {
            pendingOrder = payload.order as OrderData;
            setLatestPreview(null);
            refreshCart();
          } else if (eventType === 'delta') {
            setStatusText(null);
            setStreamingText((prev) => prev + String(payload.text ?? ''));
          } else if (eventType === 'done') {
            const finalAssistant: ChatMessageData = {
              id: payload.messageId,
              role: 'assistant',
              content: payload.content,
              toolCalls: payload.toolCalls ?? [],
              preview: pendingPreview,
              order: pendingOrder,
              createdAt: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, finalAssistant]);
            setStreamingText('');
            setLiveTraces([]);
            setStatusText(null);
            if (resolvedConvId) {
              loadConversations();
            }
          } else if (eventType === 'error') {
            throw new Error(payload.message ?? 'Genie encountered an error');
          }
        }
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send message');
      setStatusText(null);
      setStreamingText('');
    } finally {
      setStreaming(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA]">
        <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#FAFAFA] lg:flex-row">
      {/* LEFT SIDEBAR */}
      <aside className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white lg:w-72 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600 text-white">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                Twiggy <span className="text-orange-600">Genie</span>
              </p>
              <p className="text-[10px] font-medium text-slate-400">
                {user.city} • {user.diet.toUpperCase()}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={startNewChat}
            title="New conversation"
            className="rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-orange-50 hover:text-orange-600"
          >
            <MessageSquarePlus className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={startNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>New Conversation</span>
          </button>
        </div>

        <div className="hidden flex-1 overflow-y-auto px-3 py-1 lg:block">
          <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Chat History
          </p>
          {conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-slate-400">
              No previous conversations yet.
            </p>
          ) : (
            <ul className="space-y-1">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => selectConversation(c.id)}
                    className={`w-full truncate rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                      activeConversationId === c.id
                        ? 'bg-orange-50 text-orange-700'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {c.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav className="grid grid-cols-4 gap-1 border-t border-slate-100 p-2 lg:grid-cols-1 lg:space-y-1 lg:p-3">
          <Link
            href="/discover"
            className="flex items-center justify-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 lg:justify-start"
          >
            <Compass className="h-4 w-4 text-orange-600" />
            <span className="hidden sm:inline">Discover Restaurants</span>
          </Link>
          <Link
            href="/orders"
            className="flex items-center justify-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 lg:justify-start"
          >
            <Package className="h-4 w-4 text-orange-600" />
            <span className="hidden sm:inline">My Orders</span>
          </Link>
          <Link
            href="/profile"
            className="flex items-center justify-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 lg:justify-start"
          >
            <User className="h-4 w-4 text-orange-600" />
            <span className="hidden sm:inline">My Profile</span>
          </Link>
          <Link
            href="/profile#mcp"
            className="flex items-center justify-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 lg:justify-start"
          >
            <Settings className="h-4 w-4 text-orange-600" />
            <span className="hidden sm:inline">MCP Settings</span>
          </Link>
        </nav>
      </aside>

      {/* CENTRE CHAT */}
      <main className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-orange-600" />
            <div>
              <h1 className="text-sm font-semibold text-slate-900">
                Twiggy Genie AI Assistant
              </h1>
              <p className="text-[11px] text-slate-500">
                Active Guardrails: {user.diet.toUpperCase()}
                {user.allergens.length > 0
                  ? ` • Blocking: ${user.allergens.join(', ')}`
                  : ''}
                {user.defaultBudgetRupees ? ` • Budget: ₹${user.defaultBudgetRupees}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowKeyPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                storedLlmConfig || serverAiConfigured
                  ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5 text-orange-600" />
              <span>
                {storedLlmConfig
                  ? 'Custom AI Key'
                  : serverAiConfigured
                    ? 'AI Key'
                    : 'Add API Key'}
              </span>
            </button>
            <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />8 MCP Tools Active
            </span>
          </div>
        </div>

        {(showKeyPanel || (!serverAiConfigured && !storedLlmConfig)) && (
          <div className="border-b border-orange-100 bg-orange-50/40 px-4 py-3 sm:px-8">
            <div className="mx-auto max-w-3xl">
              <AiKeyCard
                compact
                serverConfigured={serverAiConfigured}
                onSaved={(cfg) => {
                  setStoredLlmConfig(cfg);
                  setChatError(null);
                  if (cfg) setShowKeyPanel(false);
                }}
              />
            </div>
          </div>
        )}

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          {messages.length === 0 && !streaming ? (
            <div className="mx-auto max-w-2xl py-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
                <Sparkles className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-slate-900">
                Hi {user.name.split(' ')[0]}, what are you craving today?
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Tell me your cuisine, spice preference, budget, or delivery time. I&apos;ll
                search live restaurants in {user.city}, enforce your dietary &amp;
                allergen safety rules, and confirm before placing any order.
              </p>

              <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs font-medium text-slate-700 shadow-sm transition hover:border-orange-300 hover:bg-orange-50/40"
                  >
                    &ldquo;{prompt}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  {msg.role === 'assistant' &&
                    msg.toolCalls &&
                    msg.toolCalls.length > 0 && (
                      <div className="mb-2 w-full max-w-xl space-y-1.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          MCP Tool Trace
                        </p>
                        {msg.toolCalls.map((t) => {
                          const expanded = expandedTraceId === t.id;
                          return (
                            <div key={t.id} className="text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTraceId(expanded ? null : t.id)
                                }
                                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left hover:bg-slate-50"
                              >
                                <span className="flex items-center gap-2">
                                  {t.ok ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                  ) : (
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                                  )}
                                  <span className="font-medium text-slate-800">
                                    {t.label}
                                  </span>
                                </span>
                                {expanded ? (
                                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                                )}
                              </button>
                              <p className="pl-7 text-[11px] text-slate-500">
                                {t.summary}
                              </p>
                              {expanded && (
                                <pre className="mt-1.5 max-h-48 overflow-auto rounded-lg bg-slate-950 p-2.5 text-[10px] text-slate-200">
                                  {JSON.stringify(
                                    { tool: t.name, args: t.args, result: t.result },
                                    null,
                                    2,
                                  )}
                                </pre>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'rounded-tr-sm bg-slate-900 text-white'
                        : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800 shadow-sm'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {msg.preview && (
                    <div className="mt-2 w-full max-w-md rounded-2xl border border-orange-200 bg-orange-50/70 p-4 text-xs">
                      <p className="font-bold text-orange-900">
                        Order Preview — {msg.preview.restaurant.name}
                      </p>
                      <p className="mt-1 text-slate-700">
                        Total: <strong>₹{msg.preview.totalRupees}</strong> • ETA:{' '}
                        <strong>{msg.preview.estimatedEtaMinutes} mins</strong>
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => sendMessage('Yes, please place the order.')}
                          className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                        >
                          Yes, Confirm &amp; Order
                        </button>
                      </div>
                    </div>
                  )}

                  {msg.order && (
                    <div className="mt-2 w-full max-w-md rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
                      <p className="font-bold text-emerald-900">
                        Order {msg.order.orderNumber} Confirmed!
                      </p>
                      <p className="mt-1 text-emerald-800">
                        Status: {msg.order.status} • ETA {msg.order.estimatedEtaMinutes}{' '}
                        mins
                      </p>
                      <Link
                        href="/orders"
                        className="mt-2 inline-block font-semibold text-emerald-700 underline"
                      >
                        Track live order →
                      </Link>
                    </div>
                  )}
                </div>
              ))}

              {streaming && (
                <div className="space-y-2">
                  {statusText && (
                    <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>{statusText}</span>
                    </div>
                  )}

                  {liveTraces.length > 0 && (
                    <div className="max-w-xl space-y-1.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                      {liveTraces.map((t) => (
                        <div key={t.id} className="flex items-start gap-2 text-xs">
                          {t.status === 'running' ? (
                            <Loader2 className="mt-0.5 h-3.5 w-3.5 animate-spin text-orange-600" />
                          ) : t.ok ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-red-600" />
                          )}
                          <div>
                            <p className="font-medium text-slate-800">{t.label}</p>
                            <p className="text-[11px] text-slate-500">{t.summary}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {streamingText && (
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-800 shadow-sm">
                      {streamingText}
                    </div>
                  )}
                </div>
              )}

              {chatError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{chatError}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="border-t border-slate-200 bg-white p-4"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 focus-within:border-orange-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-orange-100">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              placeholder="Ask Genie to find food, modify your cart, or track an order..."
              className="flex-1 bg-transparent px-2 py-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              aria-label="Send message"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600 text-white transition hover:bg-orange-700 disabled:opacity-40"
            >
              {streaming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>
        </form>
      </main>

      {/* RIGHT CART PANEL */}
      <div className="hidden w-80 shrink-0 p-4 xl:block">
        <CartPanel
          externalPreview={latestPreview}
          onOrderPlaced={() => router.push('/orders')}
        />
      </div>
    </div>
  );
}
