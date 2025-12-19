// Vercel serverless function timeout (5 minutes for long video processing)
export const maxDuration = 300;

import { NextRequest } from "next/server";
import { streamObject } from "ai";
import { z } from "zod";
import {
  getVideoData,
  getMetadata,
  extractVideoId,
} from "@/lib/youtube/fetcher";
import {
  formatVideoNote,
  formatMetadataOnlyNote,
  type AISummarySection,
} from "@/lib/craft/formatter";
import { sendToCraft } from "@/lib/craft/api-client";
import { translateTranscript } from "@/lib/ai/translator";
import {
  createAIModel,
  type AIProvider,
  type AIConfig,
} from "@/lib/ai/provider";
import { getEnvVarName } from "@/lib/ai/provider";
import { getLanguageByCode } from "@/lib/languages";
import {
  getProcessingConfig,
  processTiered,
  buildSystemPrompt,
  type TierConfig,
} from "@/lib/ai/tiered-processor";
import { AdaptiveVideoSummarySchema } from "@/lib/ai/schema";
import { UsageTracker, toSerializableReport } from "@/lib/ai/usage-tracker";
import type { TokenUsage } from "@/lib/ai/pricing";
import { extractActionItems } from "@/lib/ai/action-extractor";
import { generateCopyPrompts } from "@/lib/prompts/generator";
import { deriveMcpUrl } from "@/lib/craft/documents-api";
import type { ActionItem } from "@/lib/ai/schema";
import {
  parseAdvancedSettings,
  type AdvancedSettings,
} from "@/lib/ai/advanced-settings";
import { classifyAIError, extractRetryAfter } from "@/lib/ai/error-types";

// Legacy hardcoded endpoint - no longer used, now passed from client
// const CRAFT_API_ENDPOINT = "https://connect.craft.do/links/FVBsVrDjAKW/api/v1";

// System prompt for AI - kept for backward compatibility, but buildSystemPrompt preferred
const AI_SYSTEM_PROMPT = `You are an expert YouTube video analyst. Transform transcripts into informative summaries.

## OUTPUT REQUIREMENTS

### TLDR (2-3 sentences):
- Mention SPECIFIC topics/names (not "several topics discussed")
- Capture the video's value proposition

### Section Summaries (150-250 chars each):
Each section MUST include:
- Main announcement/topic
- Specific details: Names, dates, companies
- Host reaction/opinion when relevant

✅ GOOD: "The sequel brings back Samara Weaving for another deadly game with her sister (Kathryn Newton). The trailer shows intense action but the host worries the formula may feel repetitive."

❌ BAD: "This section discusses the sequel." / "Information is provided about the film."`;

interface SSEEvent {
  event: string;
  data:
    | Record<string, unknown>
    | { current: number; total: number; section: string };
}

// SSE chunk size for optimal streaming (8KB chunks)
const SSE_CHUNK_SIZE = 8192;

// Connection timeout (5 minutes for long video processing)
const CONNECTION_TIMEOUT = 5 * 60 * 1000;

function createSSEStream(
  processFunc: (send: (event: SSEEvent) => void) => Promise<void>,
  abortSignal?: AbortSignal,
) {
  const encoder = new TextEncoder();
  let isAborted = false;
  let connectionTimeoutId: NodeJS.Timeout | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      // Track pending writes for backpressure
      let pendingWrites = 0;
      const MAX_PENDING_WRITES = 10;

      // Handle client disconnect via abort signal
      if (abortSignal) {
        abortSignal.addEventListener("abort", () => {
          isAborted = true;
          if (connectionTimeoutId) clearTimeout(connectionTimeoutId);
          try {
            controller.close();
          } catch {
            // Already closed
          }
        });
      }

      // Connection timeout - close if no activity
      const resetTimeout = () => {
        if (connectionTimeoutId) clearTimeout(connectionTimeoutId);
        connectionTimeoutId = setTimeout(() => {
          if (!isAborted) {
            isAborted = true;
            try {
              const timeoutMsg = `event: error\ndata: ${JSON.stringify({
                message: "Connection timed out due to inactivity",
                errorType: "timeout",
              })}\n\n`;
              controller.enqueue(encoder.encode(timeoutMsg));
              controller.close();
            } catch {
              // Already closed
            }
          }
        }, CONNECTION_TIMEOUT);
      };

      resetTimeout();

      const send = async (event: SSEEvent) => {
        if (isAborted) return;

        // Reset timeout on activity
        resetTimeout();

        // Simple backpressure: wait if too many pending writes
        while (pendingWrites >= MAX_PENDING_WRITES && !isAborted) {
          await new Promise((r) => setTimeout(r, 10));
        }

        if (isAborted) return;

        const message = `event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`;
        const encoded = encoder.encode(message);

        // Chunk large messages for better streaming
        if (encoded.length > SSE_CHUNK_SIZE) {
          for (let i = 0; i < encoded.length; i += SSE_CHUNK_SIZE) {
            if (isAborted) return;
            const chunk = encoded.slice(i, i + SSE_CHUNK_SIZE);
            pendingWrites++;
            try {
              controller.enqueue(chunk);
            } finally {
              pendingWrites--;
            }
          }
        } else {
          pendingWrites++;
          try {
            controller.enqueue(encoded);
          } finally {
            pendingWrites--;
          }
        }
      };

      try {
        await processFunc(send);
      } catch (error) {
        if (isAborted) return;

        // Use centralized error classification
        const classified = classifyAIError(error);
        const retryAfterMs = extractRetryAfter(error) || classified.retryAfterMs;

        console.error(`[API:ERROR] Type: ${classified.type}`);
        console.error(`[API:ERROR] Message: ${classified.message}`);
        console.error(`[API:ERROR] Recoverable: ${classified.recoverable}`);
        if (retryAfterMs) {
          console.error(`[API:ERROR] Retry after: ${retryAfterMs}ms`);
        }

        // Send error event to client with full details
        send({
          event: "error",
          data: {
            message: classified.message,
            errorType: classified.type,
            recoverable: classified.recoverable,
            retryAfterMs,
          },
        });
      } finally {
        if (connectionTimeoutId) clearTimeout(connectionTimeoutId);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // Disable nginx buffering
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// Helper to format timestamp
function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

// Build AI prompt from video data
function buildAIPrompt(
  transcript: Array<{ text: string; offset: number }>,
  chapters: Array<{ title: string; timestamp: number; formattedTime: string }>,
  videoTitle: string,
  videoDuration: number,
): string {
  const fullTranscript = transcript
    .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
    .join("\n");

  const chaptersSection =
    chapters.length > 0
      ? `## CHAPTERS\n${chapters.map((ch, i) => `${i + 1}. [${ch.formattedTime}] ${ch.title}`).join("\n")}`
      : "No chapters - identify 5 main topics";

  return `# VIDEO: ${videoTitle} (${formatTimestamp(videoDuration)})

${chaptersSection}

## TRANSCRIPT
${fullTranscript}

Analyze and provide:
1. TLDR: 2-3 sentences with specific names/topics
2. 5 sections: Each with title, timestamp, and 150-250 char summary`;
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const {
    youtubeUrl,
    craftApiKey, // Legacy - kept for backward compatibility but not used
    craftConnectionUrl,
    craftDocumentId,
    aiProvider,
    aiApiKey,
    aiModel,
    outputLanguage,
    metadataOnly,
    aiFreeMode = false,
    aiSummaryEnabled = true,
    actionItemsEnabled = false,
    advancedSettings: rawAdvancedSettings,
  } = body;

  // Parse and validate advanced settings with defaults
  const advancedSettings = parseAdvancedSettings(rawAdvancedSettings);

  if (!youtubeUrl || !craftConnectionUrl || !craftDocumentId) {
    return new Response(JSON.stringify({ error: "Missing required fields: youtubeUrl, craftConnectionUrl, and craftDocumentId are required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Log request start for debugging
  console.log(`[API:START] ====== VIDEO PROCESSING ======`);
  console.log(`[API:START] Video URL: ${youtubeUrl}`);
  console.log(`[API:START] Provider: ${aiProvider || "none"}`);
  console.log(`[API:START] Model: ${aiModel || "default"}`);
  console.log(`[API:START] Language: ${outputLanguage || "en"}`);
  console.log(`[API:START] AI Summary: ${aiSummaryEnabled}`);
  console.log(`[API:START] Action Items: ${actionItemsEnabled}`);
  console.log(`[API:START] AI Free Mode: ${aiFreeMode}`);
  console.log(`[API:START] Metadata Only: ${metadataOnly}`);

  // Pass abort signal for client disconnect handling
  return createSSEStream(async (send) => {
    const timing: Record<string, number> = {};

    // Initialize usage tracker for AI cost transparency
    const usageTracker = new UsageTracker();

    // ============ METADATA ONLY MODE ============
    if (metadataOnly) {
      // Step 1: Fetch metadata
      send({
        event: "step",
        data: { step: "fetch-metadata", status: "active" },
      });
      const fetchStart = Date.now();
      const metadata = await getMetadata(youtubeUrl);
      const videoId = extractVideoId(youtubeUrl);
      timing.fetch = (Date.now() - fetchStart) / 1000;
      send({
        event: "step",
        data: { step: "fetch-metadata", status: "done", time: timing.fetch },
      });

      // Get language info
      const langInfo = outputLanguage
        ? getLanguageByCode(outputLanguage)
        : null;

      // Format metadata-only note
      const blocks = formatMetadataOnlyNote({
        id: videoId || metadata.id,
        title: metadata.title,
        channel: metadata.author_name,
        duration: undefined,
        originalLanguage: outputLanguage || undefined,
        originalLanguageName: langInfo?.name || undefined,
      });

      // Step 2: Send to Craft
      send({ event: "step", data: { step: "craft", status: "active" } });
      const craftStart = Date.now();
      const craftResult = await sendToCraft(
        blocks,
        { apiEndpoint: craftConnectionUrl, documentId: craftDocumentId },
        metadata.title,
        (progress) => {
          send({
            event: "craft-progress",
            data: progress,
          });
        },
      );
      timing.craft = (Date.now() - craftStart) / 1000;

      if (!craftResult.success) {
        send({
          event: "step",
          data: { step: "craft", status: "error", error: craftResult.error },
        });
        throw new Error(craftResult.error || "Failed to create Craft note");
      }
      send({
        event: "step",
        data: { step: "craft", status: "done", time: timing.craft },
      });

      // Complete
      send({
        event: "complete",
        data: {
          success: true,
          metadataOnly: true,
          video: {
            title: metadata.title,
            channel: metadata.author_name,
            duration: "N/A",
          },
          craft: { blocksCreated: blocks.length },
          timing,
        },
      });
      return;
    }

    // ============ FULL PROCESSING MODE ============

    // Helper for staggered delays
    const stagger = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // Phase 1: Fetch video data (with staggered substeps)
    send({ event: "step", data: { step: "video-info", status: "active" } });
    const fetchStart = Date.now();

    // This triggers transcript fetch which includes metadata
    const videoData = await getVideoData(youtubeUrl);
    const totalFetchTime = (Date.now() - fetchStart) / 1000;

    // Stagger the substep completions for smooth feel
    const videoInfoTime = Math.min(0.3, totalFetchTime * 0.1);
    send({
      event: "step",
      data: { step: "video-info", status: "done", time: videoInfoTime },
    });
    await stagger(150);

    send({ event: "step", data: { step: "transcript", status: "active" } });
    await stagger(200);
    const transcriptTime = Math.max(0.1, totalFetchTime * 0.85);
    send({
      event: "step",
      data: { step: "transcript", status: "done", time: transcriptTime },
    });
    await stagger(150);

    send({ event: "step", data: { step: "chapters", status: "active" } });
    await stagger(150);
    const chaptersTime = Math.max(0.1, totalFetchTime * 0.05);
    timing.fetch = totalFetchTime;
    send({
      event: "step",
      data: { step: "chapters", status: "done", time: chaptersTime },
    });

    let tldr: string | undefined;
    let aiSummary: AISummarySection[] | undefined;
    let translatedTranscript: string | null = null;
    let actionItems: ActionItem[] | undefined;

    // AI-free mode handling
    if (aiFreeMode) {
      send({ event: "step", data: { step: "prompts", status: "active" } });

      // Generate copy prompts for manual AI processing (MCP array + manual)
      const { mcpPrompts, manualPrompts, mcpPrompt } = generateCopyPrompts(
        videoData,
        videoData.transcript,
        {
          aiSummaryEnabled,
          actionItemsEnabled,
          translationEnabled: !!outputLanguage && outputLanguage !== "en",
          targetLanguageCode: outputLanguage,
          documentId: craftDocumentId, // Include document ID for precise location
        },
      );
      console.log("[API:AI-FREE] Generated prompts:", {
        options: { aiSummaryEnabled, actionItemsEnabled, translationEnabled: !!outputLanguage && outputLanguage !== "en" },
        mcpPromptsCount: mcpPrompts?.length,
        mcpPromptIds: mcpPrompts?.map(p => p.id),
        manualPromptsCount: manualPrompts?.length,
        manualPromptIds: manualPrompts?.map(p => p.id),
      });

      send({
        event: "step",
        data: { step: "prompts", status: "done", time: 0.1 },
      });

      // Finalize group - format step
      send({ event: "step", data: { step: "format", status: "active" } });

      const blocks = formatVideoNote(videoData, {
        aiFreeMode: true,
        actionItemsEnabled, // Pass flag for placeholder
        translationEnabled: !!outputLanguage && outputLanguage !== "en", // Pass flag for translated transcript placeholder
        outputLanguage,
        includeFullTranscript: true,
      });

      timing.format = 0.1;
      send({
        event: "step",
        data: { step: "format", status: "done", time: timing.format },
      });

      // Send to Craft
      send({ event: "step", data: { step: "craft", status: "active" } });
      const craftStart = Date.now();
      const craftResult = await sendToCraft(
        blocks,
        { apiEndpoint: craftConnectionUrl, documentId: craftDocumentId },
        videoData.title,
        (progress) => {
          send({
            event: "craft-progress",
            data: progress,
          });
        },
      );
      timing.craft = (Date.now() - craftStart) / 1000;

      // Check for Craft errors
      if (!craftResult.success) {
        send({
          event: "step",
          data: { step: "craft", status: "error", error: craftResult.error },
        });
        throw new Error(craftResult.error || "Failed to create Craft note");
      }

      send({
        event: "step",
        data: { step: "craft", status: "done", time: timing.craft },
      });

      // Complete with full payload (was "done" - client only handles "complete")
      const craftMcpUrl = deriveMcpUrl(craftConnectionUrl);
      console.log("[API:AI-FREE] Sending complete event:", {
        mcpPromptsCount: mcpPrompts?.length,
        hasMcpPrompt: !!mcpPrompt,
        hasManualPrompts: !!manualPrompts?.length,
        craftMcpUrl,
      });
      send({
        event: "complete",
        data: {
          success: true,
          aiFreeMode: true,
          mcpPrompts, // NEW: Array of focused MCP prompts
          mcpPrompt, // Legacy: single unified MCP prompt
          manualPrompts, // Manual prompts (TLDR, Summary, Translation with embedded transcript)
          copyPrompts: manualPrompts, // Legacy: keep for backwards compatibility
          craftMcpUrl, // MCP server URL for user to connect
          video: {
            id: videoData.id,
            title: videoData.title,
            channel: videoData.channel,
            duration: videoData.duration,
          },
          craft: { blocksCreated: blocks.length },
          timing,
        },
      });
      return;
    }

    if (aiProvider && aiApiKey) {
      const aiConfig: AIConfig = {
        provider: aiProvider as AIProvider,
        apiKey: aiApiKey,
        model: aiModel,
      };

      // Set model info for usage tracking
      usageTracker.setModelInfo(aiModel || "default", aiProvider);

      const needsTranslation = outputLanguage && outputLanguage !== "en";
      const summaryStart = Date.now();

      // Start translation in background (if needed)
      let translationPromise: Promise<{
        text: string | null;
        usage: TokenUsage;
      }> | null = null;
      if (needsTranslation) {
        send({
          event: "step",
          data: { step: "translate-prep", status: "active" },
        });
        await stagger(100);
        send({
          event: "step",
          data: { step: "translate-prep", status: "done", time: 0.1 },
        });
        send({
          event: "step",
          data: { step: "translate-content", status: "active" },
        });

        // Start translation in parallel - don't await yet
        translationPromise = translateTranscript(
          videoData.transcript,
          outputLanguage,
          aiConfig,
          (progress) => {
            // Stream translation progress
            send({
              event: "translation-focus",
              data: {
                chunk: progress.lastChunkPreview,
                progress: `${progress.completedChunks}/${progress.totalChunks}`,
              },
            });
          },
          {
            chunkSize: advancedSettings.chunkSize,
            concurrentRequests: advancedSettings.concurrentRequests,
            retryAttempts: advancedSettings.retryAttempts,
            failureThreshold: advancedSettings.failureThreshold,
          },
        );
      }

      // AI streaming - analyze step
      send({ event: "step", data: { step: "analyze", status: "active" } });
      await stagger(200);
      send({
        event: "step",
        data: { step: "analyze", status: "done", time: 0.2 },
      });

      // Request summary step - shows we're preparing the AI call
      send({
        event: "step",
        data: { step: "request-summary", status: "active" },
      });

      // Summary step - NOW uses tiered processing based on video duration
      try {
        // Get tier config based on video duration
        const durationMinutes = videoData.durationSeconds / 60;
        const tierConfig = getProcessingConfig(durationMinutes);

        // Send tier info to client
        send({
          event: "tier-info",
          data: {
            tier: tierConfig.tier,
            approach: tierConfig.approach,
            maxSections: tierConfig.maxSections,
            timeout: tierConfig.timeout,
          },
        });

        // Mark request-summary done, start actual summary generation
        await stagger(100);
        send({
          event: "step",
          data: { step: "request-summary", status: "done", time: 0.1 },
        });
        send({ event: "step", data: { step: "summary", status: "active" } });

        const model = createAIModel(aiConfig);
        const langInfo = outputLanguage
          ? getLanguageByCode(outputLanguage)
          : null;

        // Build language-aware system prompt using new helper
        const systemPrompt = buildSystemPrompt(
          outputLanguage,
          langInfo?.name,
          langInfo?.native,
        );

        const streamStartTime = Date.now();
        console.log(
          `[AI] Starting ${tierConfig.approach} processing for ${durationMinutes.toFixed(1)}min video (${tierConfig.tier} tier)`,
        );

        // Use tiered processing for LONG/EXTENDED videos
        if (
          tierConfig.approach === "two-pass" ||
          tierConfig.approach === "hierarchical"
        ) {
          // Two-pass or hierarchical for long videos
          const result = await processTiered(
            videoData.transcript,
            videoData.title,
            videoData.durationSeconds,
            aiConfig,
            {
              outputLanguage,
              languageName: langInfo?.name,
              nativeScript: langInfo?.native,
              timeoutMultiplier: advancedSettings.timeoutMultiplier,
              onProgress: (stage, progress) => {
                send({
                  event: "tier-progress",
                  data: { stage, progress: Math.round(progress) },
                });
              },
              onPartial: (partial) => {
                send({
                  event: "ai-chunk",
                  data: partial as Record<string, unknown>,
                });
              },
            },
          );

          // Track usage from tiered processing
          usageTracker.addSummaryUsage(result.usage);

          tldr = result.summary.tldr || "";
          aiSummary =
            result.summary.sections?.map((s) => ({
              title: s.t || "",
              content: s.c || "",
              timestamp: s.ts || "0:00",
              timestampSeconds: s.sec || 0,
            })) || [];

          console.log(
            `[AI] ${tierConfig.tier} complete: ${aiSummary.length} sections in ${result.processingTime.toFixed(1)}s`,
          );
        } else {
          // Single-pass or adaptive for SHORT/MEDIUM videos
          // Use streamObject with ADAPTIVE schema (no maxOutputTokens limit!)
          const fullTranscript = videoData.transcript
            .map(
              (seg) =>
                `[${Math.floor(seg.offset / 60)}:${String(Math.floor(seg.offset % 60)).padStart(2, "0")}] ${seg.text}`,
            )
            .join("\n");

          const chaptersSection =
            videoData.chapters.length > 0
              ? `## CHAPTERS\n${videoData.chapters.map((ch, i) => `${i + 1}. [${ch.formattedTime}] ${ch.title}`).join("\n")}`
              : `No chapters - identify ${tierConfig.minSections}-${tierConfig.maxSections} main topics`;

          const prompt = `# VIDEO: ${videoData.title} (${videoData.duration})

${chaptersSection}

## TRANSCRIPT
${fullTranscript}

Analyze and provide:
1. TLDR: 2-3 sentences with specific names/topics
2. ${tierConfig.minSections}-${tierConfig.maxSections} sections based on content complexity`;

          console.log(`[API:AI] Starting streamObject | Provider: ${aiProvider} | Model: ${aiModel} | mode: json`);
          const streamStartTime = Date.now();

          const {
            partialObjectStream,
            object: finalObjectPromise,
            usage: usagePromise,
          } = streamObject({
            model,
            schema: AdaptiveVideoSummarySchema,
            schemaName: "AdaptiveVideoSummary",
            schemaDescription: `YouTube video summary. Generate ${tierConfig.minSections}-${tierConfig.maxSections} sections.`,
            system: systemPrompt,
            prompt,
            // NO maxOutputTokens - let AI complete naturally to avoid cutoffs
            temperature: 0,
            maxRetries: 2,
            abortSignal: AbortSignal.timeout(tierConfig.timeout),
          });

          // Stream partial results to client via SSE
          type PartialSummary = {
            tldr?: string;
            sections?: Array<{
              t?: string;
              ts?: string;
              sec?: number;
              c?: string;
            }>;
          };
          const accumulatedPartial: PartialSummary = {};
          let chunkCount = 0;

          for await (const partial of partialObjectStream) {
            chunkCount++;
            const p = partial as PartialSummary;

            // Accumulate: keep the most complete version of each field
            if (p.tldr) accumulatedPartial.tldr = p.tldr;
            if (
              p.sections &&
              p.sections.length > (accumulatedPartial.sections?.length || 0)
            ) {
              accumulatedPartial.sections = p.sections;
            }

            // Log progress
            if (
              chunkCount % 5 === 1 ||
              (p.sections?.length || 0) >
                (accumulatedPartial.sections?.length || 0) - 1
            ) {
              console.log(
                `[AI] Chunk #${chunkCount}: tldr=${p.tldr?.length || 0}chars, sections=${p.sections?.length || 0}/${tierConfig.maxSections}`,
              );
            }

            send({
              event: "ai-chunk",
              data: partial as Record<string, unknown>,
            });
          }

          const streamDuration = (
            (Date.now() - streamStartTime) /
            1000
          ).toFixed(1);
          console.log(
            `[AI] Streaming complete in ${streamDuration}s: ${chunkCount} chunks, sections=${accumulatedPartial.sections?.length || 0}/${tierConfig.maxSections}`,
          );

          // Get usage after stream completes
          try {
            const streamUsage = await usagePromise;
            if (streamUsage) {
              usageTracker.addSummaryUsage(streamUsage as TokenUsage);
            }
          } catch {
            // Usage might not be available
          }

          // Await final complete object
          let finalSummary: z.infer<typeof AdaptiveVideoSummarySchema>;
          try {
            finalSummary = await finalObjectPromise;
            console.log(
              `[AI] Final: TLDR (${finalSummary.tldr?.length || 0} chars), ${finalSummary.sections?.length || 0} sections`,
            );
          } catch (parseError) {
            console.warn(
              `[AI] Final parse failed: ${parseError instanceof Error ? parseError.message : parseError}`,
            );
            finalSummary = {
              tldr: accumulatedPartial.tldr || "",
              sections: (accumulatedPartial.sections || []).map((s) => ({
                t: s.t || "",
                ts: s.ts || "0:00",
                sec: s.sec || 0,
                c: s.c || "",
              })),
            };
          }

          tldr = finalSummary.tldr || "";
          aiSummary =
            finalSummary.sections?.map((s) => ({
              title: s.t || "",
              content: s.c || "",
              timestamp: s.ts || "0:00",
              timestampSeconds: s.sec || 0,
            })) || [];
        }

        const summaryTime = (Date.now() - summaryStart) / 1000;
        timing.summary = summaryTime;
        send({
          event: "step",
          data: { step: "summary", status: "done", time: summaryTime },
        });

        // TLDR step done (already streamed)
        send({
          event: "step",
          data: { step: "tldr", status: "done", time: 0.1 },
        });

        // Now wait for translation to complete (was running in parallel)
        if (translationPromise) {
          const translateStart = Date.now();

          send({
            event: "translation-focus",
            data: { chunk: "Processing transcript...", progress: "0%" },
          });

          try {
            const translationResult = await translationPromise;
            translatedTranscript = translationResult.text;
            const translateTime = (Date.now() - translateStart) / 1000;
            timing.translation = translateTime;

            // Track translation usage
            usageTracker.addTranslationUsage(translationResult.usage);

            send({
              event: "translation-focus",
              data: { chunk: null, progress: "100%" },
            });

            if (translatedTranscript) {
              send({
                event: "step",
                data: {
                  step: "translate-content",
                  status: "done",
                  time: translateTime,
                },
              });
              await stagger(100);
              send({
                event: "step",
                data: { step: "translate-merge", status: "active" },
              });
              await stagger(100);
              send({
                event: "step",
                data: { step: "translate-merge", status: "done", time: 0.1 },
              });
            } else {
              // Translation failed (likely rate limit) - notify user
              console.warn(
                `[Translation] Translation returned null - likely rate limit or quota issue`,
              );
              send({
                event: "translation-error",
                data: {
                  message: `Translation failed due to ${aiProvider.toUpperCase()} API rate limits. The video will be saved without translated transcript. Try again in 1-2 minutes.`,
                  provider: aiProvider,
                  canRetry: true,
                },
              });
              send({
                event: "step",
                data: {
                  step: "translate-content",
                  status: "warning",
                  time: translateTime,
                  warning: "Rate limit - skipped translation",
                },
              });
              send({
                event: "step",
                data: { step: "translate-merge", status: "done", time: 0 },
              });
            }
          } catch (error) {
            send({
              event: "translation-focus",
              data: { chunk: null, progress: "error" },
            });

            const errorMsg =
              error instanceof Error ? error.message : String(error);

            // Check if it's a rate limit error
            const isRateLimit =
              errorMsg.includes("Resource has been exhausted") ||
              errorMsg.includes("quota") ||
              errorMsg.includes("rate limit") ||
              errorMsg.includes("429");

            if (isRateLimit) {
              send({
                event: "translation-error",
                data: {
                  message: `${aiProvider.toUpperCase()} API rate limit exceeded. Try again in 1-2 minutes.`,
                  provider: aiProvider,
                  canRetry: true,
                },
              });
            }

            send({
              event: "step",
              data: {
                step: "translate-content",
                status: "error",
                error: isRateLimit ? "Rate limit exceeded" : errorMsg,
              },
            });
            send({
              event: "step",
              data: { step: "translate-merge", status: "done", time: 0 },
            });
          }
        }
      } catch (error) {
        timing.summary = (Date.now() - summaryStart) / 1000;
        const errorMsg = error instanceof Error ? error.message : String(error);
        const isMissingKeyError = errorMsg.includes("No API key");
        const isQuotaError =
          errorMsg.includes("Resource has been exhausted") ||
          errorMsg.includes("quota") ||
          errorMsg.includes("rate limit") ||
          errorMsg.includes("429");

        let displayError = errorMsg;
        if (isMissingKeyError) {
          displayError = `No ${aiProvider.toUpperCase()} API key found. Set ${getEnvVarName(aiProvider as AIProvider)}.`;
        } else if (isQuotaError) {
          displayError = `${aiProvider.toUpperCase()} API quota exceeded. Wait 1-2 minutes or check your usage limits.`;
          console.error(`[AI] Quota error for ${aiProvider}:`, errorMsg);
        }

        send({
          event: "step",
          data: {
            step: "summary",
            status: "error",
            time: timing.summary,
            error: displayError,
          },
        });
        throw error;
      }

      // Extract action items if enabled
      if (actionItemsEnabled) {
        send({
          event: "step",
          data: { step: "action-items", status: "active" },
        });
        const actionStart = Date.now();

        // Get language info for action items (if multi-language mode)
        const actionLangInfo = outputLanguage
          ? getLanguageByCode(outputLanguage)
          : null;

        try {
          const result = await extractActionItems(
            videoData.transcript,
            videoData.title,
            aiConfig,
            actionLangInfo?.name, // Pass language name for translation
            { maxOutputTokens: advancedSettings.maxOutputTokens },
          );
          actionItems = result.actionItems;
          usageTracker.addSummaryUsage(result.usage);

          const actionTime = (Date.now() - actionStart) / 1000;
          send({
            event: "step",
            data: { step: "action-items", status: "done", time: actionTime },
          });
        } catch (error) {
          console.error("[Action Items] Extraction failed:", error);
          send({
            event: "step",
            data: { step: "action-items", status: "error" },
          });
          // Continue without action items - not a fatal error
        }
      }
    }

    // Phase 4: Format note
    await stagger(100);
    send({ event: "step", data: { step: "format", status: "active" } });
    const formatStart = Date.now();

    console.log("[Craft] Formatting note with AI content", {
      hasTldr: !!tldr,
      tldrLength: tldr?.length || 0,
      sectionsCount: aiSummary?.length || 0,
      videoTitle: videoData.title,
    });

    const blocks = formatVideoNote(videoData, {
      tldr,
      aiSummary,
      actionItems,
      outputLanguage,
      translatedTranscript,
      includeFullTranscript: true,
    });

    // Validate blocks structure for debugging
    const countUndefinedMarkdown = (blks: typeof blocks, depth = 0): number => {
      let count = 0;
      for (const b of blks) {
        if (b.markdown === undefined) count++;
        if (b.content) count += countUndefinedMarkdown(b.content, depth + 1);
      }
      return count;
    };
    const undefinedCount = countUndefinedMarkdown(blocks);
    console.log("[Craft] Formatted blocks validation:", {
      totalBlocks: blocks.length,
      hasTopLevelMarkdown: blocks[0]?.markdown !== undefined,
      contentBlocksCount: blocks[0]?.content?.length || 0,
      undefinedMarkdownCount: undefinedCount,
    });
    if (undefinedCount > 0) {
      console.warn(`[Craft] WARNING: ${undefinedCount} blocks have undefined markdown - will be sanitized by api-client`);
    }

    timing.format = (Date.now() - formatStart) / 1000;
    await stagger(100);
    send({
      event: "step",
      data: { step: "format", status: "done", time: timing.format },
    });
    await stagger(100);

    // Phase 5: Send to Craft
    send({ event: "step", data: { step: "craft", status: "active" } });
    const craftStart = Date.now();
    const craftResult = await sendToCraft(
      blocks,
      { apiEndpoint: craftConnectionUrl, documentId: craftDocumentId },
      videoData.title,
      (progress) => {
        send({
          event: "craft-progress",
          data: progress,
        });
      },
    );
    timing.craft = (Date.now() - craftStart) / 1000;

    if (!craftResult.success) {
      send({
        event: "step",
        data: { step: "craft", status: "error", error: craftResult.error },
      });
      throw new Error(craftResult.error || "Failed to create Craft note");
    }
    send({
      event: "step",
      data: { step: "craft", status: "done", time: timing.craft },
    });

    // Build deep link to the created block
    const firstBlockId = craftResult.blockIds?.[0];
    // Use the document ID for deep linking - open the document directly
    const craftUrl = firstBlockId
      ? `craftdocs://open?blockId=${firstBlockId}`
      : "craftdocs://";

    // Complete - include usage report
    const usageReport = usageTracker.getReport();

    send({
      event: "complete",
      data: {
        success: true,
        video: {
          id: videoData.id,
          title: videoData.title,
          channel: videoData.channel,
          channelUrl: videoData.channelUrl,
          duration: videoData.duration,
        },
        ai: {
          provider: aiProvider || "none",
          model: aiModel || "default",
          tldr: tldr || null,
          tldrLength: tldr?.length || 0,
          sectionsCount: aiSummary?.length || 0,
        },
        craft: {
          blocksCreated: craftResult.blockIds?.length || 0,
          craftUrl,
        },
        timing,
        // NEW: Include cost/usage data
        usage: aiProvider ? toSerializableReport(usageReport) : null,
      },
    });
  });
}
