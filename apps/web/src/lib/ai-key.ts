export interface StoredLlmConfig {
  provider: 'gemini' | 'openai';
  apiKey: string;
  model: string;
}

const LLM_STORAGE_KEY = 'twiggy_genie_llm_config';

export function getStoredLlmConfig(): StoredLlmConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LLM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLlmConfig>;
    if (!parsed.apiKey || typeof parsed.apiKey !== 'string') return null;
    return {
      provider: parsed.provider === 'openai' ? 'openai' : 'gemini',
      apiKey: parsed.apiKey.trim(),
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : parsed.provider === 'openai'
            ? 'gpt-4o-mini'
            : 'gemini-2.5-flash',
    };
  } catch {
    return null;
  }
}

export function saveStoredLlmConfig(config: StoredLlmConfig): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(
    LLM_STORAGE_KEY,
    JSON.stringify({
      provider: config.provider,
      apiKey: config.apiKey.trim(),
      model: config.model.trim(),
    }),
  );
}

export function clearStoredLlmConfig(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(LLM_STORAGE_KEY);
}
