import { streamObject, generateObject } from "ai";
import { z } from "zod";
import {
  AdaptiveVideoSummarySchema,
  TopicExtractionSchema,
  ChunkSummarySchema,
  SectionSchema,
  type AdaptiveVideoSummary,
  type Section,
} from "./schema";
import { createAIModel, getProviderOptions, type AIConfig } from "./provider";
import type { TokenUsage } from "./pricing";
import {
  generateRequestId,
  logProcessingInit,
  logAIRequest,
  logAIResponse,
  logAIError,
  logProcessingComplete,
  logAIStreamProgress,
  createStreamHeartbeat,
  logTimingBreakdown,
  logPartialSnapshot,
} from "./debug-utils";
import { classifyAIError, extractRetryAfter } from "./error-types";

// Video duration tiers
export type VideoTier = "SHORT" | "MEDIUM" | "LONG" | "EXTENDED";

export interface TierConfig {
  tier: VideoTier;
  approach: "single-pass" | "adaptive" | "two-pass" | "hierarchical";
  maxSections: number;
  minSections: number;
  timeout: number;
  useMiniFastModel: boolean;
}

// Get processing config based on video duration
export function getProcessingConfig(durationMinutes: number): TierConfig {
  if (durationMinutes <= 15) {
    return {
      tier: "SHORT",
      approach: "single-pass",
      maxSections: 5,
      minSections: 3,
      timeout: 90000, // Increased from 60s for slower models like GPT-5 Mini
      useMiniFastModel: true,
    };
  }
  if (durationMinutes <= 45) {
    return {
      tier: "MEDIUM",
      approach: "adaptive",
      maxSections: 8,
      minSections: 5,
      timeout: 120000, // Increased from 90s
      useMiniFastModel: true,
    };
  }
  if (durationMinutes <= 90) {
    return {
      tier: "LONG",
      approach: "two-pass",
      maxSections: 10,
      minSections: 6,
      timeout: 150000, // Increased from 120s
      useMiniFastModel: false,
    };
  }
  return {
    tier: "EXTENDED",
    approach: "hierarchical",
    maxSections: 12,
    minSections: 8,
    timeout: 210000, // Increased from 180s
    useMiniFastModel: false,
  };
}

// Format timestamp from seconds
function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

// Chunk transcript for hierarchical processing
export function chunkTranscript(
  transcript: Array<{ text: string; offset: number }>,
  options: { targetTokens?: number; overlapTokens?: number } = {},
): Array<{
  segments: Array<{ text: string; offset: number }>;
  startTime: number;
  endTime: number;
  index: number;
}> {
  const { targetTokens = 4000, overlapTokens = 200 } = options;

  // Rough estimate: 1 token ≈ 4 chars
  const charsPerChunk = targetTokens * 4;
  const overlapChars = overlapTokens * 4;

  const chunks: Array<{
    segments: Array<{ text: string; offset: number }>;
    startTime: number;
    endTime: number;
    index: number;
  }> = [];

  let currentChunk: Array<{ text: string; offset: number }> = [];
  let currentChars = 0;
  let chunkIndex = 0;

  for (let i = 0; i < transcript.length; i++) {
    const segment = transcript[i];
    currentChunk.push(segment);
    currentChars += segment.text.length;

    if (currentChars >= charsPerChunk) {
      chunks.push({
        segments: [...currentChunk],
        startTime: currentChunk[0].offset,
        endTime: segment.offset,
        index: chunkIndex++,
      });

      // Start new chunk with overlap
      const overlapSegments: Array<{ text: string; offset: number }> = [];
      let overlapSize = 0;
      for (
        let j = currentChunk.length - 1;
        j >= 0 && overlapSize < overlapChars;
        j--
      ) {
        overlapSegments.unshift(currentChunk[j]);
        overlapSize += currentChunk[j].text.length;
      }
      currentChunk = overlapSegments;
      currentChars = overlapSize;
    }
  }

  // Add remaining segments as final chunk
  if (currentChunk.length > 0) {
    chunks.push({
      segments: currentChunk,
      startTime: currentChunk[0].offset,
      endTime: currentChunk[currentChunk.length - 1].offset,
      index: chunkIndex,
    });
  }

  return chunks;
}

// Build system prompt with language support
export function buildSystemPrompt(
  outputLanguage?: string,
  languageName?: string,
  nativeScript?: string,
): string {
  let systemPrompt = `You are an expert YouTube video analyst. Transform transcripts into informative summaries.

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

  if (outputLanguage && outputLanguage !== "en") {
    const langDisplay = languageName || outputLanguage;
    const scriptDisplay = nativeScript || langDisplay;
    systemPrompt += `\n\n## OUTPUT LANGUAGE: ${langDisplay}
Write ALL output in ${langDisplay} using ${scriptDisplay} script.
Keep entity names (people, companies, movies) in their ORIGINAL form.`;
  }

  return systemPrompt;
}

// Two-pass topic extraction for long videos
export async function extractTopics(
  transcript: Array<{ text: string; offset: number }>,
  videoTitle: string,
  durationMinutes: number,
  aiConfig: AIConfig,
  config: TierConfig,
): Promise<z.infer<typeof TopicExtractionSchema>> {
  const model = createAIModel({
    ...aiConfig,
    // Use mini model for fast topic extraction
    model: aiConfig.provider === "openai" ? "gpt-4o-mini" : aiConfig.model,
  });

  const transcriptText = transcript
    .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
    .join("\n");

  const callStart = logAIRequest("extractTopics", aiConfig.provider, aiConfig.model || "default", { schema: "TopicExtraction" });
  const { object, usage } = await generateObject({
    model,
    schema: TopicExtractionSchema,
    prompt: `# VIDEO: ${videoTitle} (${durationMinutes} minutes)

Identify ${config.minSections}-${config.maxSections} main topics/sections in this video.
Focus on the most important segments that viewers would want to know about.

## TRANSCRIPT
${transcriptText.slice(0, 30000)}`, // Limit for topic extraction
    maxRetries: 2,
    providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
  });
  logAIResponse("extractTopics", callStart, (usage as TokenUsage)?.totalTokens);

  return object;
}

// Summarize a single topic/section
export async function summarizeTopic(
  topic: { title: string; approximateTimestamp: string; keyPoints: string[] },
  relevantTranscript: string,
  aiConfig: AIConfig,
  systemPrompt: string,
  durationMinutes: number,
): Promise<Section> {
  const model = createAIModel(aiConfig);

  const callStart = logAIRequest("summarizeTopic", aiConfig.provider, aiConfig.model || "default", { schema: "Section" });
  const { object, usage } = await generateObject({
    model,
    schema: SectionSchema,
    system: systemPrompt,
    prompt: `Summarize this section about "${topic.title}" starting at ${topic.approximateTimestamp}.

Key points to cover: ${topic.keyPoints.join(", ")}

Transcript excerpt:
${relevantTranscript}

Generate a detailed 150-250 char summary with specific details.`,
    maxRetries: 1,
    providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
  });
  logAIResponse("summarizeTopic", callStart, (usage as TokenUsage)?.totalTokens);

  return object;
}

// Hierarchical summarization for extended videos
export async function hierarchicalSummarize(
  chunks: ReturnType<typeof chunkTranscript>,
  videoTitle: string,
  aiConfig: AIConfig,
  systemPrompt: string,
  config: TierConfig,
  durationMinutes: number,
  onProgress?: (stage: string, progress: number) => void,
): Promise<AdaptiveVideoSummary> {
  const model = createAIModel(aiConfig);

  // Stage 1: Summarize each chunk in parallel
  onProgress?.("chunk-summaries", 0);
  const chunkSummaries = await Promise.all(
    chunks.map(async (chunk, i) => {
      const chunkText = chunk.segments.map((s) => s.text).join(" ");
      const callStart = logAIRequest("hierarchicalChunk", aiConfig.provider, aiConfig.model || "default", { schema: "ChunkSummary" });
      const { object, usage } = await generateObject({
        model: createAIModel({
          ...aiConfig,
          model:
            aiConfig.provider === "openai" ? "gpt-4o-mini" : aiConfig.model,
        }),
        schema: ChunkSummarySchema,
        prompt: `Summarize this segment (${formatTimestamp(chunk.startTime)} - ${formatTimestamp(chunk.endTime)}) of "${videoTitle}":

${chunkText.slice(0, 15000)}

Identify the main topic and 3-5 key points.`,
        maxRetries: 1,
        providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
      });
      logAIResponse("hierarchicalChunk", callStart, (usage as TokenUsage)?.totalTokens);
      onProgress?.("chunk-summaries", ((i + 1) / chunks.length) * 100);
      return object;
    }),
  );

  // Stage 2: Synthesize into final summary
  onProgress?.("synthesis", 0);
  const summaryText = chunkSummaries
    .map(
      (cs) =>
        `[${cs.timeRange}] ${cs.mainTopic}: ${cs.summary}\nKey points: ${cs.keyPoints.join("; ")}`,
    )
    .join("\n\n");

  const synthStart = logAIRequest("hierarchicalSynth", aiConfig.provider, aiConfig.model || "default", { schema: "AdaptiveVideoSummary" });
  const { object: finalSummary, usage: synthUsage } = await generateObject({
    model,
    schema: AdaptiveVideoSummarySchema,
    system: systemPrompt,
    prompt: `Create a comprehensive summary of "${videoTitle}" from these ${chunks.length} segment summaries.

Generate ${config.minSections}-${config.maxSections} sections that capture the full narrative arc.

## SEGMENT SUMMARIES
${summaryText}

Ensure sections flow logically and cover all major topics.`,
    maxRetries: 2,
    providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
  });
  logAIResponse("hierarchicalSynth", synthStart, (synthUsage as TokenUsage)?.totalTokens);

  onProgress?.("synthesis", 100);
  return finalSummary;
}

// Main tiered processing function
export interface TieredProcessResult {
  summary: AdaptiveVideoSummary;
  tier: VideoTier;
  approach: string;
  processingTime: number;
  usage: TokenUsage;
}

export async function processTiered(
  transcript: Array<{ text: string; offset: number }>,
  videoTitle: string,
  durationSeconds: number,
  aiConfig: AIConfig,
  options: {
    outputLanguage?: string;
    languageName?: string;
    nativeScript?: string;
    timeoutMultiplier?: number;
    onProgress?: (stage: string, progress: number) => void;
    onPartial?: (partial: Record<string, unknown>) => void;
  } = {},
): Promise<TieredProcessResult> {
  const startTime = Date.now();
  const durationMinutes = durationSeconds / 60;
  const baseConfig = getProcessingConfig(durationMinutes);

  // Apply timeout multiplier from advanced settings
  const timeoutMultiplier = options.timeoutMultiplier ?? 1;
  const config = {
    ...baseConfig,
    timeout: Math.round(baseConfig.timeout * timeoutMultiplier),
  };

  // Generate request ID for tracking
  const requestId = generateRequestId(aiConfig.provider);
  const transcriptChars = transcript.reduce((acc, s) => acc + s.text.length, 0);

  // Log initialization
  logProcessingInit({
    requestId,
    provider: aiConfig.provider,
    model: aiConfig.model,
    durationMinutes,
    tier: config.tier,
    approach: config.approach,
    timeout: config.timeout,
    transcriptSegments: transcript.length,
    transcriptChars,
  });

  if (timeoutMultiplier !== 1) {
    console.log(
      `[AI Tier] Timeout adjusted: ${baseConfig.timeout}ms -> ${config.timeout}ms (${timeoutMultiplier}x)`,
    );
  }

  const systemPrompt = buildSystemPrompt(
    options.outputLanguage,
    options.languageName,
    options.nativeScript,
  );

  let summary: AdaptiveVideoSummary;

  // Track total usage across all AI calls
  const totalUsage: TokenUsage = {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };

  const addUsage = (usage: TokenUsage | undefined) => {
    if (usage) {
      totalUsage.inputTokens =
        (totalUsage.inputTokens || 0) + (usage.inputTokens || 0);
      totalUsage.outputTokens =
        (totalUsage.outputTokens || 0) + (usage.outputTokens || 0);
      totalUsage.totalTokens =
        (totalUsage.totalTokens || 0) + (usage.totalTokens || 0);
    }
  };

  switch (config.approach) {
    case "hierarchical": {
      // Extended videos (90+ min): Chunk → summarize → synthesize
      const chunks = chunkTranscript(transcript);
      console.log(`[AI Tier] Hierarchical: ${chunks.length} chunks`);

      // Stage 1: Summarize each chunk in parallel
      options.onProgress?.("chunk-summaries", 0);
      const chunkSummaries = await Promise.all(
        chunks.map(async (chunk, i) => {
          const chunkText = chunk.segments.map((s) => s.text).join(" ");
          const chunkStart = logAIRequest("processTiered:hierarchical:chunk", aiConfig.provider, aiConfig.model || "default", { schema: "ChunkSummary" });
          const result = await generateObject({
            model: createAIModel({
              ...aiConfig,
              model:
                aiConfig.provider === "openai" ? "gpt-4o-mini" : aiConfig.model,
            }),
            schema: ChunkSummarySchema,
            prompt: `Summarize this segment (${formatTimestamp(chunk.startTime)} - ${formatTimestamp(chunk.endTime)}) of "${videoTitle}":

${chunkText.slice(0, 15000)}

Identify the main topic and 3-5 key points.`,
            maxRetries: 1,
            providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
          });
          logAIResponse("processTiered:hierarchical:chunk", chunkStart, (result.usage as TokenUsage)?.totalTokens);
          addUsage(result.usage as TokenUsage);
          options.onProgress?.(
            "chunk-summaries",
            ((i + 1) / chunks.length) * 100,
          );
          return result.object;
        }),
      );

      // Stage 2: Synthesize into final summary
      options.onProgress?.("synthesis", 0);
      const summaryText = chunkSummaries
        .map(
          (cs) =>
            `[${cs.timeRange}] ${cs.mainTopic}: ${cs.summary}\nKey points: ${cs.keyPoints.join("; ")}`,
        )
        .join("\n\n");

      const model = createAIModel(aiConfig);
      const synthStart = logAIRequest("processTiered:hierarchical:synth", aiConfig.provider, aiConfig.model || "default", { schema: "AdaptiveVideoSummary" });
      const synthResult = await generateObject({
        model,
        schema: AdaptiveVideoSummarySchema,
        system: systemPrompt,
        prompt: `Create a comprehensive summary of "${videoTitle}" from these ${chunks.length} segment summaries.

Generate ${config.minSections}-${config.maxSections} sections that capture the full narrative arc.

## SEGMENT SUMMARIES
${summaryText}

Ensure sections flow logically and cover all major topics.`,
        maxRetries: 2,
        providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
      });
      logAIResponse("processTiered:hierarchical:synth", synthStart, (synthResult.usage as TokenUsage)?.totalTokens);

      addUsage(synthResult.usage as TokenUsage);
      summary = synthResult.object;
      options.onProgress?.("synthesis", 100);
      break;
    }

    case "two-pass": {
      // Long videos (45-90 min): Topic extraction → parallel summaries
      console.log(`[AI Tier] Two-pass: extracting topics first`);
      options.onProgress?.("topic-extraction", 0);

      const topicModel = createAIModel({
        ...aiConfig,
        model: aiConfig.provider === "openai" ? "gpt-4o-mini" : aiConfig.model,
      });

      const transcriptText = transcript
        .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
        .join("\n");

      const topicsStart = logAIRequest("processTiered:two-pass:topics", aiConfig.provider, aiConfig.model || "default", { schema: "TopicExtraction" });
      const topicsResult = await generateObject({
        model: topicModel,
        schema: TopicExtractionSchema,
        prompt: `# VIDEO: ${videoTitle} (${durationMinutes} minutes)

Identify ${config.minSections}-${config.maxSections} main topics/sections in this video.
Focus on the most important segments that viewers would want to know about.

## TRANSCRIPT
${transcriptText.slice(0, 30000)}`,
        maxRetries: 2,
        providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
      });
      logAIResponse("processTiered:two-pass:topics", topicsStart, (topicsResult.usage as TokenUsage)?.totalTokens);

      addUsage(topicsResult.usage as TokenUsage);
      const topics = topicsResult.object;

      options.onProgress?.("topic-extraction", 100);
      console.log(`[AI Tier] Found ${topics.topics.length} topics`);

      // Build full transcript for reference
      const fullTranscript = transcript
        .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
        .join("\n");

      // Summarize each topic in parallel
      options.onProgress?.("section-summaries", 0);
      const sections = await Promise.all(
        topics.topics.map(async (topic, i) => {
          const model = createAIModel(aiConfig);
          const sectionStart = logAIRequest("processTiered:two-pass:section", aiConfig.provider, aiConfig.model || "default", { schema: "Section" });
          const sectionResult = await generateObject({
            model,
            schema: SectionSchema,
            system: systemPrompt,
            prompt: `Summarize this section about "${topic.title}" starting at ${topic.approximateTimestamp}.

Key points to cover: ${topic.keyPoints.join(", ")}

Transcript excerpt:
${fullTranscript.slice(0, 20000)}

Generate a detailed 150-250 char summary with specific details.`,
            maxRetries: 1,
            providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
          });
          logAIResponse("processTiered:two-pass:section", sectionStart, (sectionResult.usage as TokenUsage)?.totalTokens);
          addUsage(sectionResult.usage as TokenUsage);
          options.onProgress?.(
            "section-summaries",
            ((i + 1) / topics.topics.length) * 100,
          );
          return sectionResult.object;
        }),
      );

      // Generate TLDR from topics
      const model = createAIModel(aiConfig);
      const tldrStart = logAIRequest("processTiered:two-pass:tldr", aiConfig.provider, aiConfig.model || "default", { schema: "TLDR" });
      const tldrResult = await generateObject({
        model,
        schema: z.object({ tldr: z.string() }),
        system: systemPrompt,
        prompt: `Write a 2-3 sentence TLDR for "${videoTitle}" covering these topics: ${topics.topics.map((t) => t.title).join(", ")}`,
        providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
      });
      logAIResponse("processTiered:two-pass:tldr", tldrStart, (tldrResult.usage as TokenUsage)?.totalTokens);

      addUsage(tldrResult.usage as TokenUsage);

      summary = {
        tldr: tldrResult.object.tldr,
        sections,
      };
      break;
    }

    case "adaptive":
    case "single-pass":
    default: {
      // Short/Medium videos: Single streamObject call with adaptive schema
      const modelInitStart = Date.now();
      const model = createAIModel(aiConfig);
      const modelInitMs = Date.now() - modelInitStart;

      const fullTranscript = transcript
        .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
        .join("\n");

      const streamStart = logAIRequest("processTiered:single-pass:stream", aiConfig.provider, aiConfig.model || "default", {
        schema: "AdaptiveVideoSummary",
        timeout: config.timeout,
      });

      // Create heartbeat to detect stuck streams
      const heartbeat = createStreamHeartbeat(requestId);
      let firstChunkTime: number | null = null;

      const {
        partialObjectStream,
        object: finalObjectPromise,
        usage: usagePromise,
      } = streamObject({
        model,
        schema: AdaptiveVideoSummarySchema,
        schemaName: "AdaptiveVideoSummary",
        schemaDescription: `YouTube video summary. Generate ${config.minSections}-${config.maxSections} sections based on content.`,
        system: systemPrompt,
        prompt: `# VIDEO: ${videoTitle} (${formatTimestamp(durationSeconds)})

Analyze and provide:
1. TLDR: 2-3 sentences with specific names/topics
2. ${config.minSections}-${config.maxSections} sections based on content complexity

## TRANSCRIPT
${fullTranscript}`,
        temperature: 0,
        maxRetries: 2,
        abortSignal: AbortSignal.timeout(config.timeout),
        providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
      });

      // Stream partials to callback with heartbeat
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let accumulated: any = {};
      let chunkCount = 0;
      try {
        for await (const partial of partialObjectStream) {
          // Record first chunk timing
          if (firstChunkTime === null) {
            firstChunkTime = Date.now() - streamStart;
            console.log(`[AI:TIMING] First chunk received after ${firstChunkTime}ms`);
          }
          
          heartbeat.tick();
          chunkCount++;
          accumulated = { ...accumulated, ...partial };
          logAIStreamProgress(
            chunkCount,
            (partial as { tldr?: string }).tldr?.length || 0,
            (partial as { sections?: unknown[] }).sections?.length || 0,
          );
          options.onPartial?.(partial as Record<string, unknown>);
        }
      } catch (streamError) {
        // Classify the error for user-friendly message
        const classified = classifyAIError(streamError);
        const retryAfter = extractRetryAfter(streamError);
        
        // Log the error with full context
        logAIError(streamError, {
          provider: aiConfig.provider,
          model: aiConfig.model,
          operation: "processTiered:single-pass:stream",
          requestId,
        });
        
        // Log partial snapshot for debugging
        logPartialSnapshot(requestId, accumulated);
        
        // Throw error with user-friendly message
        const err = new Error(classified.message);
        (err as Error & { errorType: string; recoverable: boolean; retryAfterMs?: number }).errorType = classified.type;
        (err as Error & { errorType: string; recoverable: boolean; retryAfterMs?: number }).recoverable = classified.recoverable;
        if (retryAfter || classified.retryAfterMs) {
          (err as Error & { errorType: string; recoverable: boolean; retryAfterMs?: number }).retryAfterMs = retryAfter || classified.retryAfterMs;
        }
        throw err;
      }

      // Stop heartbeat monitoring
      heartbeat.stop();

      // Log timing breakdown
      const totalStreamMs = Date.now() - streamStart;
      logTimingBreakdown({
        requestId,
        modelInitMs,
        firstChunkMs: firstChunkTime || totalStreamMs,
        totalMs: totalStreamMs,
        chunkCount,
      });

      // Get usage after stream completes
      try {
        const streamUsage = await usagePromise;
        addUsage(streamUsage as TokenUsage);
        logAIResponse("processTiered:single-pass:stream", streamStart, (streamUsage as TokenUsage)?.totalTokens);
      } catch (usageError) {
        console.warn("[AI Tier] Usage data unavailable:", usageError);
        logAIResponse("processTiered:single-pass:stream", streamStart);
      }

      try {
        summary = await finalObjectPromise;
      } catch (parseError) {
        // Log partial snapshot before error details
        logPartialSnapshot(requestId, accumulated);
        
        logAIError(parseError, {
          provider: aiConfig.provider,
          model: aiConfig.model,
          operation: "processTiered:single-pass:parse",
          requestId,
        });
        console.warn("[AI Tier] Final object parse failed, using accumulated partial:", parseError);
        
        // Fallback to accumulated partial
        const sections = (accumulated.sections || [])
          .filter((s: unknown): s is Record<string, unknown> => s != null)
          .map((s: Record<string, unknown>) => ({
            t: String(s?.t || ""),
            ts: String(s?.ts || "0:00"),
            sec: Number(s?.sec || 0),
            c: String(s?.c || ""),
          }));

        summary = {
          tldr: String(accumulated.tldr || ""),
          sections,
        };
      }
      break;
    }
  }

  const processingTime = (Date.now() - startTime) / 1000;

  // Log completion with full metrics
  logProcessingComplete({
    requestId,
    provider: aiConfig.provider,
    model: aiConfig.model,
    tier: config.tier,
    processingTime,
    inputTokens: totalUsage.inputTokens,
    outputTokens: totalUsage.outputTokens,
    totalTokens: totalUsage.totalTokens,
    sectionsCount: summary.sections.length,
    tldrLength: summary.tldr?.length || 0,
  });

  return {
    summary,
    tier: config.tier,
    approach: config.approach,
    processingTime,
    usage: totalUsage,
  };
}
