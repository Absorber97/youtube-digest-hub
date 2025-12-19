import { MODEL_CATALOG, getDefaultModelForProvider } from "@/lib/ai/models";
import type { AIProvider } from "@/lib/ai-keys-storage";

const STORAGE_KEY = "craftie_ai_defaults";

export interface AiDefaults {
  defaultProvider: AIProvider | null;
  defaultModels: Partial<Record<AIProvider, string>>;
}

const EMPTY_DEFAULTS: AiDefaults = {
  defaultProvider: null,
  defaultModels: {},
};

function isAIProvider(value: unknown): value is AIProvider {
  return value === "openai" || value === "google" || value === "anthropic";
}

function isValidModel(provider: AIProvider, modelId: unknown): modelId is string {
  if (typeof modelId !== "string" || !modelId) return false;
  return (MODEL_CATALOG[provider] || []).some((m) => m.id === modelId);
}

export function loadAiDefaults(): AiDefaults {
  if (typeof window === "undefined") return EMPTY_DEFAULTS;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    console.log("[defaults-storage] loadAiDefaults raw:", raw);
    if (!raw) {
      console.log("[defaults-storage] loadAiDefaults: no data, returning empty");
      return EMPTY_DEFAULTS;
    }

    const parsed = JSON.parse(raw) as Partial<AiDefaults>;

    const defaultProvider =
      parsed.defaultProvider && isAIProvider(parsed.defaultProvider)
        ? parsed.defaultProvider
        : null;

    const defaultModels: Partial<Record<AIProvider, string>> = {};
    if (parsed.defaultModels && typeof parsed.defaultModels === "object") {
      for (const provider of ["openai", "google", "anthropic"] as const) {
        const modelId = (parsed.defaultModels as Record<string, unknown>)[
          provider
        ];
        if (isValidModel(provider, modelId)) {
          defaultModels[provider] = modelId;
        }
      }
    }

    const result = { defaultProvider, defaultModels };
    console.log("[defaults-storage] loadAiDefaults result:", result);
    return result;
  } catch (e) {
    console.error("[defaults-storage] loadAiDefaults error:", e);
    return EMPTY_DEFAULTS;
  }
}

export function getDefaultModelForProviderFromDefaults(
  provider: AIProvider,
): string {
  const defaults = loadAiDefaults();
  const fromStorage = defaults.defaultModels[provider];
  if (fromStorage && isValidModel(provider, fromStorage)) return fromStorage;
  return getDefaultModelForProvider(provider);
}

export function saveAiDefaults(partial: Partial<AiDefaults>): AiDefaults {
  console.log("[defaults-storage] saveAiDefaults called with:", partial);
  if (typeof window === "undefined") return EMPTY_DEFAULTS;

  const current = loadAiDefaults();
  const merged: AiDefaults = {
    defaultProvider:
      partial.defaultProvider !== undefined
        ? partial.defaultProvider
        : current.defaultProvider,
    defaultModels: {
      ...current.defaultModels,
      ...(partial.defaultModels || {}),
    },
  };

  // Sanitize
  if (merged.defaultProvider && !isAIProvider(merged.defaultProvider)) {
    merged.defaultProvider = null;
  }
  for (const provider of ["openai", "google", "anthropic"] as const) {
    const modelId = merged.defaultModels[provider];
    if (modelId && !isValidModel(provider, modelId)) {
      delete merged.defaultModels[provider];
    }
  }

  console.log("[defaults-storage] saveAiDefaults merged result:", merged);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  return merged;
}
