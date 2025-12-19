import { getModelPricing, type ModelPricing } from "./models";
import type { AIProvider } from "./provider";

export type { ModelPricing };

export interface TokenUsage {
  inputTokens?: number; // Vercel AI SDK v5 field name
  outputTokens?: number; // Vercel AI SDK v5 field name
  totalTokens?: number;
}

// Default pricing for unknown models (conservative estimate)
const DEFAULT_PRICING: ModelPricing = {
  inputPer1M: 1.0,
  outputPer1M: 3.0,
};

export function getPricing(provider: AIProvider, model: string): ModelPricing {
  return getModelPricing(provider, model);
}

export function calculateCost(
  usage: TokenUsage,
  provider: AIProvider,
  model: string,
): { inputCost: number; outputCost: number; totalCost: number } {
  const pricing = getPricing(provider, model);
  const inputTokens = usage.inputTokens || 0;
  const outputTokens = usage.outputTokens || 0;

  const inputCost = (inputTokens / 1_000_000) * pricing.inputPer1M;
  const outputCost = (outputTokens / 1_000_000) * pricing.outputPer1M;

  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
  };
}

export function formatCost(cost: number): string {
  if (cost < 0.0001) {
    return "<$0.0001";
  }
  if (cost < 0.01) {
    return `~$${cost.toFixed(4)}`;
  }
  if (cost < 1) {
    return `~$${cost.toFixed(3)}`;
  }
  return `~$${cost.toFixed(2)}`;
}

export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}k`;
  }
  return tokens.toString();
}
