import { generateText } from "ai";
import { createAIModel, type AIConfig } from "./provider";
import { getLanguageByCode } from "../languages";
import type { TranscriptSegment } from "../youtube/fetcher";
import type { TokenUsage } from "./pricing";

interface ChunkData {
  text: string;
  startTime: number;
  endTime: number;
}

interface TranslationChunk {
  index: number;
  translated: string;
  startTime: number;
  failed: boolean;
}

const MAX_CHUNK_CHARS = 1500; // Reduced from 2000 for more reliable translation
const MAX_FAILURE_RATE = 0.4; // Increased from 0.3 - abort if >40% chunks fail
const MAX_RETRIES_PER_CHUNK = 2; // Retry failed chunks before giving up

// Provider-specific concurrency limits (reduced for stability)
const MAX_CONCURRENT: Record<string, number> = {
  openai: 4, // Reduced from 6 for better rate limit handling
  google: 6, // Reduced from 8
};
const DEFAULT_CONCURRENT = 4;

// Provider-specific timeouts (increased for reliability)
const CHUNK_TIMEOUT_MS: Record<string, number> = {
  openai: 60000, // 60s (increased from 30s)
  google: 45000, // 45s (increased from 30s)
};
const DEFAULT_TIMEOUT_MS = 60000;

export interface TranslationResult {
  text: string | null;
  usage: TokenUsage;
}

export interface TranslationProgress {
  completedChunks: number;
  totalChunks: number;
  lastChunkPreview: string;
}

export interface TranslationOptions {
  chunkSize?: number;
  concurrentRequests?: number;
  retryAttempts?: number;
  failureThreshold?: number;
}

/**
 * Translate transcript to target language using chunked parallel processing
 * Based on Vercel AI SDK best practices for long document processing
 */
export async function translateTranscript(
  transcript: TranscriptSegment[],
  targetLanguage: string,
  config: AIConfig,
  onProgress?: (progress: TranslationProgress) => void,
  options?: TranslationOptions,
): Promise<TranslationResult> {
  // Apply options with defaults
  const maxChunkChars = options?.chunkSize ?? MAX_CHUNK_CHARS;
  const maxConcurrent =
    options?.concurrentRequests ??
    MAX_CONCURRENT[config.provider] ??
    DEFAULT_CONCURRENT;
  const maxRetries = options?.retryAttempts ?? MAX_RETRIES_PER_CHUNK;
  const maxFailureRate = options?.failureThreshold ?? MAX_FAILURE_RATE;
  // Get full language name for better translation quality
  const langInfo = getLanguageByCode(targetLanguage);
  const languageName = langInfo?.name || targetLanguage;
  const nativeScript = langInfo?.native || languageName;

  console.log(
    `[Translator] Starting translation to ${languageName} (${nativeScript}) with ${config.provider}`,
  );

  // Track total usage across all chunks
  const totalUsage: TokenUsage = {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };

  // 1. Chunk transcript with configurable size (sentence-aware boundaries)
  const chunks = chunkTranscript(transcript, maxChunkChars);
  console.log(
    `[Translator] Split into ${chunks.length} chunks (max ${maxChunkChars} chars each)`,
  );

  // 2. Translate chunks in parallel with concurrency limit
  const translatedChunks = await translateChunksParallel(
    chunks,
    languageName,
    nativeScript,
    config,
    (usage) => {
      // Aggregate usage from each chunk
      totalUsage.inputTokens =
        (totalUsage.inputTokens || 0) + (usage.inputTokens || 0);
      totalUsage.outputTokens =
        (totalUsage.outputTokens || 0) + (usage.outputTokens || 0);
      totalUsage.totalTokens =
        (totalUsage.totalTokens || 0) + (usage.totalTokens || 0);
    },
    onProgress,
    chunks.length,
    { concurrentRequests: maxConcurrent, retryAttempts: maxRetries },
  );

  // 3. Check failure rate - abort if too many chunks failed
  const failedCount = translatedChunks.filter((c) => c.failed).length;
  const failureRate = failedCount / translatedChunks.length;

  if (failureRate > maxFailureRate) {
    console.error(
      `[Translator] Translation failed: ${failedCount}/${translatedChunks.length} chunks failed (${(failureRate * 100).toFixed(0)}% > ${(maxFailureRate * 100).toFixed(0)}% threshold)`,
    );
    return { text: null, usage: totalUsage };
  }

  if (failedCount > 0) {
    console.warn(
      `[Translator] ${failedCount}/${translatedChunks.length} chunks failed, but below threshold - proceeding`,
    );
  }

  // 4. Join translated chunks with timestamps
  const result = joinTranslatedChunks(translatedChunks);
  console.log(
    `[Translator] Translation complete: ${result.length} chars, ${totalUsage.totalTokens} tokens`,
  );

  return { text: result, usage: totalUsage };
}

/**
 * Chunk transcript into ~2000 char segments at sentence boundaries
 */
function chunkTranscript(
  segments: TranscriptSegment[],
  maxChars: number,
): ChunkData[] {
  const chunks: ChunkData[] = [];
  let currentText = "";
  let currentStartTime = 0;
  let currentEndTime = 0;

  for (const seg of segments) {
    const segText = seg.text.trim();
    if (!segText) continue;

    // If adding this segment exceeds limit, finalize current chunk
    if (currentText.length + segText.length + 1 > maxChars && currentText) {
      chunks.push(
        finalizeSentenceBoundary({
          text: currentText,
          startTime: currentStartTime,
          endTime: currentEndTime,
        }),
      );
      currentText = "";
      currentStartTime = seg.offset;
    }

    // Start new chunk if empty
    if (!currentText) {
      currentStartTime = seg.offset;
    }

    currentText += (currentText ? " " : "") + segText;
    currentEndTime = seg.offset + (seg.duration || 0);
  }

  // Add final chunk
  if (currentText) {
    chunks.push({
      text: currentText,
      startTime: currentStartTime,
      endTime: currentEndTime,
    });
  }

  return chunks;
}

/**
 * Try to end chunk at sentence boundary for better translation quality
 */
function finalizeSentenceBoundary(chunk: ChunkData): ChunkData {
  const text = chunk.text;

  // Find last sentence ending
  const lastPeriod = text.lastIndexOf(". ");
  const lastQuestion = text.lastIndexOf("? ");
  const lastExclaim = text.lastIndexOf("! ");

  const lastSentenceEnd = Math.max(lastPeriod, lastQuestion, lastExclaim);

  // If found a sentence boundary in the last 30% of text, split there
  if (lastSentenceEnd > text.length * 0.7) {
    return {
      ...chunk,
      text: text.substring(0, lastSentenceEnd + 1).trim(),
    };
  }

  return chunk;
}

/**
 * Translate chunks in parallel with concurrency limit
 */
async function translateChunksParallel(
  chunks: ChunkData[],
  languageName: string,
  nativeScript: string,
  config: AIConfig,
  onUsage: (usage: TokenUsage) => void,
  onProgress?: (progress: TranslationProgress) => void,
  totalChunks?: number,
  options?: {
    concurrentRequests?: number;
    retryAttempts?: number;
  },
): Promise<TranslationChunk[]> {
  const results: TranslationChunk[] = [];
  const queue = [...chunks.map((chunk, index) => ({ chunk, index }))];

  // Get concurrency from options or provider-specific default
  const concurrency =
    options?.concurrentRequests ??
    MAX_CONCURRENT[config.provider] ??
    DEFAULT_CONCURRENT;
  const maxRetries = options?.retryAttempts ?? MAX_RETRIES_PER_CHUNK;
  console.log(
    `[Translator] Using concurrency ${concurrency}, retries ${maxRetries} for ${config.provider}`,
  );

  // Process in batches
  while (queue.length > 0) {
    const batch = queue.splice(0, concurrency);

    const batchResults = await Promise.all(
      batch.map(({ chunk, index }) =>
        translateSingleChunk(
          chunk,
          languageName,
          nativeScript,
          config,
          index,
          onUsage,
          maxRetries,
        ),
      ),
    );

    results.push(...batchResults);
    console.log(
      `[Translator] Completed ${results.length}/${chunks.length} chunks`,
    );

    // Stream progress after each batch
    if (onProgress && totalChunks) {
      const lastChunk = batchResults[batchResults.length - 1];
      const preview = lastChunk.translated.slice(0, 60);
      onProgress({
        completedChunks: results.length,
        totalChunks,
        lastChunkPreview:
          preview + (lastChunk.translated.length > 60 ? "..." : ""),
      });
    }
  }

  // Sort by index to maintain order
  return results.sort((a, b) => a.index - b.index);
}

/**
 * Translate a single chunk with retry logic
 */
async function translateSingleChunk(
  chunk: ChunkData,
  languageName: string,
  nativeScript: string,
  config: AIConfig,
  index: number,
  onUsage: (usage: TokenUsage) => void,
  maxRetries: number = MAX_RETRIES_PER_CHUNK,
): Promise<TranslationChunk> {
  const model = createAIModel(config);
  const timeout = CHUNK_TIMEOUT_MS[config.provider] || DEFAULT_TIMEOUT_MS;

  const systemPrompt = `You are a professional translator specializing in ${languageName}.

TASK: Translate the following text to ${languageName} (${nativeScript}).

RULES:
1. Translate ALL content accurately and naturally
2. Use ${nativeScript} script/characters
3. Preserve the meaning, tone, and nuance
4. Keep proper nouns (names, places, brands) in their original form
5. Output ONLY the translation, no explanations or notes

LANGUAGE: ${languageName} is NOT ${languageName === "Burmese" ? "Malay" : "another similar language"}.
Write in ${nativeScript} script.`;

  // Enhanced logging
  console.log(
    `[Translator] Chunk ${index}: ${chunk.text.length} chars, timeout=${timeout}ms`,
  );

  // Retry loop with exponential backoff
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const attemptTimeout = timeout * attempt; // Increase timeout with each retry

      const result = await generateText({
        model,
        system: systemPrompt,
        prompt: chunk.text,
        maxRetries: 2,
        abortSignal: AbortSignal.timeout(attemptTimeout),
        temperature: 0.3,
      });

      // Report usage
      if (result.usage) {
        onUsage(result.usage as TokenUsage);
      }

      if (attempt > 1) {
        console.log(
          `[Translator] Chunk ${index} succeeded on attempt ${attempt}`,
        );
      }

      return {
        index,
        translated: result.text.trim(),
        startTime: chunk.startTime,
        failed: false,
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      const isTimeout =
        errorMsg.includes("timeout") || errorMsg.includes("aborted");

      console.warn(
        `[Translator] Chunk ${index} attempt ${attempt}/${maxRetries} failed:`,
        isTimeout ? "TIMEOUT" : errorMsg.slice(0, 100),
      );

      // If not last attempt and it's a timeout, wait before retry
      if (attempt < maxRetries && isTimeout) {
        const backoffMs = 1000 * attempt; // 1s, 2s backoff
        console.log(
          `[Translator] Chunk ${index} waiting ${backoffMs}ms before retry...`,
        );
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    }
  }

  // All retries exhausted
  console.error(
    `[Translator] Chunk ${index} FAILED after ${maxRetries} attempts (${chunk.text.length} chars)`,
  );
  return {
    index,
    translated: chunk.text, // Fall back to original text
    startTime: chunk.startTime,
    failed: true,
  };
}

/**
 * Join translated chunks with timestamp markers
 */
function joinTranslatedChunks(chunks: TranslationChunk[]): string {
  return chunks
    .map((chunk) => {
      const timestamp = formatTimestamp(chunk.startTime);
      return `[${timestamp}]\n${chunk.translated}`;
    })
    .join("\n\n");
}

/**
 * Format seconds to MM:SS or H:MM:SS
 */
function formatTimestamp(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
