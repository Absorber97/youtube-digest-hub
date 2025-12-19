import { calculateCost, getPricing } from "./pricing";
import type { TokenUsage, ModelPricing } from "./pricing";
import type { AIProvider } from "./provider";

export interface UsageEntry {
  inputTokens: number;
  outputTokens: number;
  cost: number;
}

export interface CostReport {
  model: string;
  provider: string;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCost: number;
  pricing: ModelPricing;
  breakdown: {
    summary: UsageEntry | null;
    translation: UsageEntry | null;
  };
}

export class UsageTracker {
  private model: string = "";
  private provider: AIProvider = "openai";
  private summaryUsage: TokenUsage | null = null;
  private translationUsage: TokenUsage | null = null;

  setModelInfo(model: string, provider: string) {
    this.model = model;
    this.provider = provider as AIProvider;
  }

  addSummaryUsage(usage: TokenUsage) {
    console.log("[UsageTracker] addSummaryUsage:", JSON.stringify(usage));
    if (this.summaryUsage) {
      // Aggregate if multiple summary calls (e.g., tiered processing)
      this.summaryUsage = {
        inputTokens:
          (this.summaryUsage.inputTokens || 0) + (usage.inputTokens || 0),
        outputTokens:
          (this.summaryUsage.outputTokens || 0) + (usage.outputTokens || 0),
        totalTokens:
          (this.summaryUsage.totalTokens || 0) + (usage.totalTokens || 0),
      };
    } else {
      this.summaryUsage = { ...usage };
    }
  }

  addTranslationUsage(usage: TokenUsage) {
    console.log("[UsageTracker] addTranslationUsage:", JSON.stringify(usage));
    if (this.translationUsage) {
      // Aggregate multiple translation chunks
      this.translationUsage = {
        inputTokens:
          (this.translationUsage.inputTokens || 0) + (usage.inputTokens || 0),
        outputTokens:
          (this.translationUsage.outputTokens || 0) + (usage.outputTokens || 0),
        totalTokens:
          (this.translationUsage.totalTokens || 0) + (usage.totalTokens || 0),
      };
    } else {
      this.translationUsage = { ...usage };
    }
  }

  getReport(): CostReport {
    const pricing = getPricing(this.provider, this.model);

    let summaryEntry: UsageEntry | null = null;
    let translationEntry: UsageEntry | null = null;

    if (this.summaryUsage) {
      const cost = calculateCost(this.summaryUsage, this.provider, this.model);
      summaryEntry = {
        inputTokens: this.summaryUsage.inputTokens || 0,
        outputTokens: this.summaryUsage.outputTokens || 0,
        cost: cost.totalCost,
      };
    }

    if (this.translationUsage) {
      const cost = calculateCost(
        this.translationUsage,
        this.provider,
        this.model,
      );
      translationEntry = {
        inputTokens: this.translationUsage.inputTokens || 0,
        outputTokens: this.translationUsage.outputTokens || 0,
        cost: cost.totalCost,
      };
    }

    const totalInputTokens =
      (summaryEntry?.inputTokens || 0) + (translationEntry?.inputTokens || 0);
    const totalOutputTokens =
      (summaryEntry?.outputTokens || 0) + (translationEntry?.outputTokens || 0);
    const totalCost = (summaryEntry?.cost || 0) + (translationEntry?.cost || 0);

    return {
      model: this.model,
      provider: this.provider,
      totalInputTokens,
      totalOutputTokens,
      totalCost,
      pricing,
      breakdown: {
        summary: summaryEntry,
        translation: translationEntry,
      },
    };
  }

  reset() {
    this.model = "";
    this.provider = "openai";
    this.summaryUsage = null;
    this.translationUsage = null;
  }
}

// Serializable version for SSE transport
export interface SerializableCostReport {
  model: string;
  provider: string;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCost: number;
  inputPer1M: number;
  outputPer1M: number;
  breakdown: {
    summary: UsageEntry | null;
    translation: UsageEntry | null;
  };
}

export function toSerializableReport(
  report: CostReport,
): SerializableCostReport {
  return {
    model: report.model,
    provider: report.provider,
    totalInputTokens: report.totalInputTokens,
    totalOutputTokens: report.totalOutputTokens,
    totalCost: report.totalCost,
    inputPer1M: report.pricing.inputPer1M,
    outputPer1M: report.pricing.outputPer1M,
    breakdown: report.breakdown,
  };
}
