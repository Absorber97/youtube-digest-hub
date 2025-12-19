export type AIProvider = "openai" | "google" | "anthropic";

// AI Mode type for dual-mode selection
export type AIMode = "byok" | "existing";

const KEY_PREFIX = "ai_key_";
const AI_MODE_KEY = "craftie_ai_mode";

export function saveApiKey(provider: AIProvider, key: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(`${KEY_PREFIX}${provider}`, key);
}

export function getApiKey(provider: AIProvider): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(`${KEY_PREFIX}${provider}`) || null;
}

export function deleteApiKey(provider: AIProvider): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(`${KEY_PREFIX}${provider}`);
}

export function getAllConfiguredProviders(): Record<AIProvider, boolean> {
  return {
    openai: !!getApiKey("openai"),
    google: !!getApiKey("google"),
    anthropic: !!getApiKey("anthropic"),
  };
}

export function getConfiguredCount(): number {
  return Object.values(getAllConfiguredProviders()).filter(Boolean).length;
}

// AI Mode persistence
export function saveAiMode(mode: AIMode): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(AI_MODE_KEY, mode);
}

export function getAiMode(): AIMode {
  if (typeof window === "undefined") return "existing";
  const saved = localStorage.getItem(AI_MODE_KEY);
  if (saved === "byok" || saved === "existing") return saved;
  // Default to "existing" (Copy & Paste mode) for new users
  return "existing";
}

export function hasAnyApiKey(): boolean {
  return getConfiguredCount() > 0;
}
