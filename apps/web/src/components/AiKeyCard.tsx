'use client';

import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, Trash2 } from 'lucide-react';
import {
  clearStoredLlmConfig,
  getStoredLlmConfig,
  saveStoredLlmConfig,
  type StoredLlmConfig,
} from '@/lib/ai-key';

interface AiKeyCardProps {
  serverConfigured?: boolean;
  onSaved?: (config: StoredLlmConfig | null) => void;
  compact?: boolean;
}

export function AiKeyCard({
  serverConfigured = false,
  onSaved,
  compact = false,
}: AiKeyCardProps) {
  const [provider, setProvider] = useState<'gemini' | 'openai'>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [showKey, setShowKey] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [hasStoredKey, setHasStoredKey] = useState(false);

  useEffect(() => {
    const existing = getStoredLlmConfig();
    if (existing) {
      setProvider(existing.provider);
      setApiKey(existing.apiKey);
      setModel(existing.model);
      setHasStoredKey(true);
    }
  }, []);

  function handleProviderChange(next: 'gemini' | 'openai') {
    setProvider(next);
    setModel(next === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!apiKey.trim()) return;
    const next: StoredLlmConfig = {
      provider,
      apiKey: apiKey.trim(),
      model: model.trim() || (provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash'),
    };
    saveStoredLlmConfig(next);
    setHasStoredKey(true);
    setSavedBanner(true);
    onSaved?.(next);
    setTimeout(() => setSavedBanner(false), 2500);
  }

  function handleClear() {
    clearStoredLlmConfig();
    setApiKey('');
    setHasStoredKey(false);
    onSaved?.(null);
  }

  return (
    <div
      className={`rounded-2xl border border-orange-200 bg-white shadow-sm ${
        compact ? 'p-4' : 'p-6 sm:p-8 rounded-3xl border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-orange-600">
          <KeyRound className="h-4 w-4" />
          <h2 className="text-sm font-bold text-slate-950">
            AI Provider &amp; API Key
          </h2>
        </div>
        {hasStoredKey ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
            Browser Key Active
          </span>
        ) : serverConfigured ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
            Server Key Active
          </span>
        ) : (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700">
            API Key Required for Chat
          </span>
        )}
      </div>

      <p className="mt-1.5 text-xs text-slate-500">
        Paste your{' '}
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-orange-600 underline"
        >
          Google Gemini API key
        </a>{' '}
        (stored locally in your browser and sent only with your own chat requests).
      </p>

      <form onSubmit={handleSave} className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700">
              AI Provider
            </label>
            <select
              value={provider}
              onChange={(e) =>
                handleProviderChange(e.target.value as 'gemini' | 'openai')
              }
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-orange-500"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI-Compatible</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700">
              Model
            </label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="gemini-2.5-flash"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-orange-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700">
            API Key
          </label>
          <div className="mt-1 flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  provider === 'gemini' ? 'AIzaSy...' : 'sk-...'
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-9 text-xs outline-none focus:border-orange-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={!apiKey.trim()}
              className="inline-flex items-center gap-1 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-orange-700 disabled:opacity-40"
            >
              {savedBanner ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Saved</span>
                </>
              ) : (
                <span>Save Key</span>
              )}
            </button>

            {hasStoredKey && (
              <button
                type="button"
                onClick={handleClear}
                title="Remove saved browser key"
                className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
