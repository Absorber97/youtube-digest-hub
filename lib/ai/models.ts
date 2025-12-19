import type { AIProvider } from "./provider";

export interface ModelPricing {
  inputPer1M: number; // $ per 1M input tokens
  outputPer1M: number; // $ per 1M output tokens
}

export interface ModelCapabilities {
  actionItems: boolean; // Reliable for action item extraction
  multiLanguage: boolean; // Reliable for translation
  summaryOnly: boolean; // Best used only for summary/TLDR
  maxDurationForFullFeatures?: number; // Max video duration (minutes) for full features
}

export interface ModelInfo {
  id: string;
  name: string;
  tagline: string;
  bestFor: string;
  icon: string;
  pricing: ModelPricing;
  capabilities: ModelCapabilities;
}

export const MODEL_CATALOG: Record<AIProvider, ModelInfo[]> = {
  openai: [
    {
      id: "gpt-5.2",
      name: "GPT-5.2",
      tagline: "Frontier reasoning. 400K context, Dec 2025.",
      bestFor: "Complex analysis, action items, multilingual",
      icon: "🧠",
      pricing: { inputPer1M: 1.75, outputPer1M: 14 },
      capabilities: {
        actionItems: true,
        multiLanguage: true,
        summaryOnly: false,
        // No limit - full features for any duration
      },
    },
    {
      id: "gpt-5-mini",
      name: "GPT-5 Mini",
      tagline: "Fast and affordable. 125K context.",
      bestFor: "Quick summaries, short videos",
      icon: "⚡",
      pricing: { inputPer1M: 0.15, outputPer1M: 0.6 },
      capabilities: {
        actionItems: true,
        multiLanguage: true,
        summaryOnly: false,
        maxDurationForFullFeatures: 20, // 20 min limit for action items & translation
      },
    },
  ],

  google: [
    {
      id: "gemini-3-pro-preview",
      name: "Gemini 3 Pro",
      tagline: "PhD-level reasoning. 1M context. Dec 2025.",
      bestFor: "Best quality, complex videos, multilingual",
      icon: "💎",
      pricing: { inputPer1M: 1.25, outputPer1M: 5 },
      capabilities: {
        actionItems: true,
        multiLanguage: true,
        summaryOnly: false,
        // No limit - full features for any duration
      },
    },
    {
      id: "gemini-3-flash-preview",
      name: "Gemini 3 Flash",
      tagline: "Frontier intelligence, fast. 1M context.",
      bestFor: "Great balance, short to medium videos",
      icon: "⚡",
      pricing: { inputPer1M: 0.075, outputPer1M: 0.3 },
      capabilities: {
        actionItems: true,
        multiLanguage: true,
        summaryOnly: false,
        maxDurationForFullFeatures: 20, // 20 min limit for action items & translation
      },
    },
  ],

  anthropic: [
    {
      id: "claude-sonnet-4-5-20250929",
      name: "Claude Sonnet 4.5",
      tagline: "Best reasoning, coding. 200K context. Oct 2025.",
      bestFor: "Complex analysis, action items, multilingual",
      icon: "🎭",
      pricing: { inputPer1M: 3, outputPer1M: 15 },
      capabilities: {
        actionItems: true,
        multiLanguage: true,
        summaryOnly: false,
        // No limit - full features for any duration
      },
    },
    {
      id: "claude-haiku-4-5-20251001",
      name: "Claude Haiku 4.5",
      tagline: "Fast and affordable. 200K context.",
      bestFor: "Quick summaries, short videos",
      icon: "⚡",
      pricing: { inputPer1M: 1, outputPer1M: 5 },
      capabilities: {
        actionItems: true,
        multiLanguage: true,
        summaryOnly: false,
        maxDurationForFullFeatures: 20, // 20 min limit for action items & translation
      },
    },
  ],
};

export function getModelsForProvider(provider: AIProvider): ModelInfo[] {
  return MODEL_CATALOG[provider] || [];
}

export function getDefaultModelForProvider(provider: AIProvider): string {
  const defaults: Record<AIProvider, string> = {
    openai: "gpt-5.2",
    google: "gemini-3-flash-preview",
    anthropic: "claude-sonnet-4-5-20250929",
  };
  return defaults[provider] || MODEL_CATALOG[provider]?.[0]?.id || "";
}

export function getModelInfo(
  provider: AIProvider,
  modelId: string,
): ModelInfo | undefined {
  return MODEL_CATALOG[provider]?.find((m) => m.id === modelId);
}

export function getModelPricing(
  provider: AIProvider,
  modelId: string,
): ModelPricing {
  const model = MODEL_CATALOG[provider]?.find((m) => m.id === modelId);
  // Default pricing if model not found (conservative estimate)
  return model?.pricing || { inputPer1M: 1.0, outputPer1M: 3.0 };
}
