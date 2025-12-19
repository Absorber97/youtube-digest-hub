"use client";

import { useState, useCallback } from "react";
import { type ProcessStep, updateStepStatus } from "@/lib/process-steps";

// Usage report from backend (matches SerializableCostReport)
export interface UsageReport {
  model: string;
  provider: string;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCost: number;
  inputPer1M: number;
  outputPer1M: number;
  breakdown: {
    summary: { inputTokens: number; outputTokens: number; cost: number } | null;
    translation: {
      inputTokens: number;
      outputTokens: number;
      cost: number;
    } | null;
  };
}

// AI Error with classification details
export interface AIError {
  message: string;
  errorType: "quota" | "rate_limit" | "auth" | "timeout" | "model_unavailable" | "parse_error" | "network" | "unknown";
  recoverable: boolean;
  retryAfterMs?: number;
}

interface CopyPrompt {
  id: string;
  title: string;
  description: string;
  content: string;
  estimatedTokens: number;
}

interface ProcessResult {
  success: boolean;
  video?: {
    id?: string;
    title: string;
    channel: string;
    duration: string;
  };
  ai?: {
    tldr?: string | null;
    provider?: string;
    model?: string;
  };
  craft?: {
    blocksCreated: number;
    craftUrl?: string;
  };
  metadataOnly?: boolean;
  copyPrompts?: CopyPrompt[]; // Legacy
  mcpPrompts?: CopyPrompt[]; // NEW: Array of focused MCP prompts
  mcpPrompt?: CopyPrompt; // Legacy: single unified MCP prompt
  manualPrompts?: CopyPrompt[]; // Manual prompts (TLDR, Summary, Translation with embedded transcript)
  craftMcpUrl?: string; // MCP server URL
  error?: string;
  usage?: UsageReport | null;
}

interface AIPartial {
  tldr: string | null;
  sectionsCount: number;
}

interface StreamedSection {
  index: number;
  title: string;
  timestamp: string;
}

// Rolling window focus states (replaces, not accumulates)
interface SectionFocus {
  current: string | null;
  progress: string;
}

interface TranslationFocus {
  chunk: string | null;
  progress: string;
}

// Craft upload progress (for chunked uploads)
interface CraftProgress {
  current: number;
  total: number;
  section: string;
}

// Translation error (rate limit notification)
interface TranslationError {
  message: string;
  provider: string;
  canRetry: boolean;
}

// Tier progress for long video processing (hierarchical/two-pass)
interface TierProgress {
  stage: "chunk-summaries" | "synthesis" | "topic-extraction" | "section-summaries";
  progress: number; // 0-100
}

// Streaming AI summary from server SSE (ai-chunk events)
interface StreamingAiSummary {
  tldr?: string;
  sections?: Array<{
    t?: string;
    ts?: string;
    sec?: number;
    c?: string;
  }>;
}

interface UseProcessStreamReturn {
  processVideo: (
    params: ProcessParams,
    initialSteps: ProcessStep[],
  ) => Promise<ProcessResult | null>;
  steps: ProcessStep[];
  isProcessing: boolean;
  error: string | null;
  aiPartial: AIPartial | null;
  streamedSections: StreamedSection[];
  // New streaming states
  streamingTldr: string;
  sectionFocus: SectionFocus | null;
  translationFocus: TranslationFocus | null;
  // AI summary streamed from server (replaces useObject)
  streamingAiSummary: StreamingAiSummary | null;
  // Craft upload progress
  craftProgress: CraftProgress | null;
  // Translation error (rate limit notification)
  translationError: TranslationError | null;
  // Tier progress for long video AI processing
  tierProgress: TierProgress | null;
  // Usage/cost report
  usageReport: UsageReport | null;
  // AI error with full classification details
  aiError: AIError | null;
  reset: () => void;
  updateStep: (
    stepId: string,
    status: ProcessStep["status"],
    time?: number,
  ) => void;
}

interface ProcessParams {
  youtubeUrl: string;
  craftApiKey?: string; // Legacy, kept for backward compatibility
  craftConnectionUrl: string;
  craftDocumentId: string;
  aiProvider?: string;
  aiApiKey?: string;
  aiModel?: string;
  outputLanguage?: string;
  metadataOnly?: boolean;
  aiFreeMode?: boolean;
  aiSummaryEnabled?: boolean;
  actionItemsEnabled?: boolean;
  advancedSettings?: {
    timeoutMultiplier?: number;
    maxOutputTokens?: number;
    chunkSize?: number;
    concurrentRequests?: number;
    retryAttempts?: number;
    failureThreshold?: number;
  };
}

export function useProcessStream(): UseProcessStreamReturn {
  const [steps, setSteps] = useState<ProcessStep[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiPartial, setAiPartial] = useState<AIPartial | null>(null);
  const [streamedSections, setStreamedSections] = useState<StreamedSection[]>(
    [],
  );

  // New streaming states
  const [streamingTldr, setStreamingTldr] = useState("");
  const [sectionFocus, setSectionFocus] = useState<SectionFocus | null>(null);
  const [translationFocus, setTranslationFocus] =
    useState<TranslationFocus | null>(null);
  // AI summary streamed from server SSE (replaces useObject)
  const [streamingAiSummary, setStreamingAiSummary] =
    useState<StreamingAiSummary | null>(null);
  // Craft upload progress
  const [craftProgress, setCraftProgress] = useState<CraftProgress | null>(
    null,
  );
  // Translation error (rate limit notification)
  const [translationError, setTranslationError] =
    useState<TranslationError | null>(null);
  // Tier progress for long video AI processing
  const [tierProgress, setTierProgress] = useState<TierProgress | null>(null);
  // Usage/cost report
  const [usageReport, setUsageReport] = useState<UsageReport | null>(null);
  // AI error with full classification details
  const [aiError, setAiError] = useState<AIError | null>(null);

  const reset = useCallback(() => {
    setSteps([]);
    setIsProcessing(false);
    setError(null);
    setAiPartial(null);
    setStreamedSections([]);
    setStreamingTldr("");
    setSectionFocus(null);
    setTranslationFocus(null);
    setStreamingAiSummary(null);
    setCraftProgress(null);
    setTranslationError(null);
    setTierProgress(null);
    setUsageReport(null);
    setAiError(null);
  }, []);

  // Allow external code to update step status (for optimistic UI updates)
  const updateStep = useCallback(
    (stepId: string, status: ProcessStep["status"], time?: number) => {
      setSteps((prev) => updateStepStatus(prev, stepId, status, time));
    },
    [],
  );

  const processVideo = useCallback(
    async (
      params: ProcessParams,
      initialSteps: ProcessStep[],
    ): Promise<ProcessResult | null> => {
      setIsProcessing(true);
      setError(null);
      setSteps(initialSteps);
      setStreamingAiSummary(null);
      setUsageReport(null);

      try {
        const response = await fetch("/api/process/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || "Failed to process video");
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error("No response stream available");
        }

        const decoder = new TextDecoder();
        let buffer = "";
        let result: ProcessResult | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          // Parse SSE events from buffer
          const lines = buffer.split("\n");
          buffer = lines.pop() || ""; // Keep incomplete line in buffer

          let currentEvent = "";
          let currentData = "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.slice(7);
            } else if (line.startsWith("data: ")) {
              currentData = line.slice(6);
            } else if (line === "" && currentEvent && currentData) {
              // End of event, process it
              try {
                const data = JSON.parse(currentData);

                if (currentEvent === "step") {
                  setSteps((prev) =>
                    updateStepStatus(
                      prev,
                      data.step,
                      data.status,
                      data.time,
                      data.error,
                    ),
                  );
                } else if (currentEvent === "ai-chunk") {
                  // AI summary streaming from server (single source of truth)
                  setStreamingAiSummary(data as StreamingAiSummary);
                  // Also update streaming TLDR for backward compatibility
                  if (data.tldr) {
                    setStreamingTldr(data.tldr);
                  }
                } else if (currentEvent === "tldr-chunk") {
                  // TLDR streaming - replace (server sends full text, not chunks)
                  setStreamingTldr(data.text);
                } else if (currentEvent === "tldr-complete") {
                  // TLDR complete - ensure full text is set
                  setStreamingTldr(data.text);
                } else if (currentEvent === "section-focus") {
                  // Rolling window - replaces previous, not accumulates
                  console.log("[Client] section-focus received:", data);
                  setSectionFocus(data as SectionFocus);
                } else if (currentEvent === "translation-focus") {
                  // Rolling window - replaces previous, not accumulates
                  setTranslationFocus(data as TranslationFocus);
                } else if (currentEvent === "translation-error") {
                  // Translation failed (rate limit) - notify user
                  console.warn("[Client] Translation error:", data);
                  setTranslationError(data as TranslationError);
                } else if (currentEvent === "tier-progress") {
                  // Long video AI processing progress (hierarchical/two-pass)
                  setTierProgress(data as TierProgress);
                } else if (currentEvent === "craft-progress") {
                  // Chunked upload progress
                  setCraftProgress(data as CraftProgress);
                } else if (currentEvent === "ai-partial") {
                  // Legacy: Streaming AI results
                  setAiPartial(data as AIPartial);
                } else if (currentEvent === "section-complete") {
                  // Legacy: Section completed
                  setStreamedSections((prev) => {
                    if (prev.some((s) => s.index === data.index)) return prev;
                    return [...prev, data as StreamedSection];
                  });
                } else if (currentEvent === "complete") {
                  console.log(
                    "[useProcessStream] complete event received:",
                    data,
                  );
                  console.log("[useProcessStream] data.success:", data.success);
                  console.log("[useProcessStream] MCP data:", {
                    mcpPromptsCount: data.mcpPrompts?.length,
                    mcpPromptIds: data.mcpPrompts?.map((p: { id: string }) => p.id),
                    hasMcpPrompt: !!data.mcpPrompt,
                    mcpPromptId: data.mcpPrompt?.id,
                    hasManualPrompts: !!data.manualPrompts?.length,
                    craftMcpUrl: data.craftMcpUrl,
                  });
                  result = data as ProcessResult;
                  // Extract usage report if present
                  if (data.usage) {
                    setUsageReport(data.usage as UsageReport);
                  }
                } else if (currentEvent === "error") {
                  // Capture full AI error details for UI display
                  console.error("[Client] AI Error received:", data);
                  const errorData = data as AIError;
                  setAiError(errorData);
                  setError(errorData.message);
                  setIsProcessing(false);
                }
              } catch (parseError) {
                console.error("Failed to parse SSE data:", parseError);
              }

              currentEvent = "";
              currentData = "";
            }
          }
        }

        setIsProcessing(false);
        return result;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "An unknown error occurred";
        setError(errorMessage);
        setIsProcessing(false);
        return null;
      }
    },
    [],
  );

  return {
    processVideo,
    steps,
    isProcessing,
    error,
    aiPartial,
    streamedSections,
    streamingTldr,
    sectionFocus,
    translationFocus,
    streamingAiSummary,
    craftProgress,
    translationError,
    tierProgress,
    usageReport,
    aiError,
    reset,
    updateStep,
  };
}
