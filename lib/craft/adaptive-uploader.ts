/**
 * Adaptive chunked uploader for Craft API
 *
 * Features:
 * - Learns from 413 (payload too large) errors
 * - Dynamically adjusts chunk size based on API response
 * - Supports unlimited video length (more chunks, not failure)
 * - Uses actual JSON byte size for accurate chunking
 * - Timeout handling with AbortController
 * - Retry with exponential backoff
 */

import type { CraftApiBlock } from "./formatter";
import type {
  CraftApiConfig,
  CraftApiResponse,
  UploadProgress,
} from "./api-client";

// Initial conservative limit (proven to work)
const INITIAL_MAX_SIZE_KB = 35;
// Minimum chunk size to prevent infinite splitting
const MIN_CHUNK_SIZE_KB = 5;
// How much to reduce on 413 error (40% reduction)
const SIZE_REDUCTION_FACTOR = 0.6;
// How much to increase on success (5% increase, conservative)
const SIZE_INCREASE_FACTOR = 1.05;
// Maximum we'll ever try (Craft's hard limit is ~38-40KB)
const ABSOLUTE_MAX_SIZE_KB = 40;
// Timeout per request (30 seconds)
const REQUEST_TIMEOUT_MS = 30000;
// Max retries per request
const MAX_REQUEST_RETRIES = 3;

// Learned limit persists across uploads (module-level state)
let learnedMaxSizeKB = INITIAL_MAX_SIZE_KB;
let consecutiveSuccesses = 0;

// Metrics for debugging
export const craftMetrics = {
  uploadAttempts: 0,
  uploadSuccesses: 0,
  uploadFailures: 0,
  timeoutErrors: 0,
  error413Count: 0,
  totalResponseTimeMs: 0,
  requestCount: 0,
};

export interface AdaptiveUploadConfig {
  apiKey?: string; // Optional for public access
  apiEndpoint: string;
  documentId?: string; // For Documents API (multi-doc connections)
  onProgress?: (progress: UploadProgress) => void;
  onSizeAdjustment?: (newSizeKB: number, reason: string) => void;
}

export interface ChunkMetadata {
  label: string;
  sizeKB: number;
  blocks: CraftApiBlock[];
  parentId?: string;
}

/**
 * Get current learned chunk size limit
 */
export function getLearnedChunkSize(): number {
  return learnedMaxSizeKB;
}

/**
 * Reset learned chunk size to initial value
 */
export function resetLearnedChunkSize(): void {
  learnedMaxSizeKB = INITIAL_MAX_SIZE_KB;
  consecutiveSuccesses = 0;
  console.log(`[Adaptive] Reset chunk size to ${learnedMaxSizeKB}KB`);
}

/**
 * Calculate actual JSON byte size of blocks
 */
function getBlocksSizeKB(blocks: CraftApiBlock[]): number {
  return JSON.stringify(blocks).length / 1024;
}

/**
 * Check if error is a 413 payload too large error
 */
function is413Error(error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("413") ||
      msg.includes("payload too large") ||
      msg.includes("request entity too large") ||
      msg.includes("body exceeded")
    );
  }
  return false;
}

/**
 * Check if error is a timeout error
 */
function isTimeoutError(error: unknown): boolean {
  if (error instanceof Error) {
    return error.name === 'AbortError' || error.message.includes('timeout');
  }
  return false;
}

/**
 * Adjust learned size based on upload result
 */
function adjustLearnedSize(
  success: boolean,
  attemptedSizeKB: number,
  onAdjustment?: (newSizeKB: number, reason: string) => void,
): void {
  if (!success) {
    // 413 error - reduce limit
    learnedMaxSizeKB = Math.max(
      MIN_CHUNK_SIZE_KB,
      learnedMaxSizeKB * SIZE_REDUCTION_FACTOR,
    );
    consecutiveSuccesses = 0;

    const reason = `413 error at ${attemptedSizeKB.toFixed(1)}KB → reduced to ${learnedMaxSizeKB.toFixed(1)}KB`;
    console.log(`[Adaptive] ${reason}`);
    onAdjustment?.(learnedMaxSizeKB, reason);
  } else {
    // Success - cautiously increase limit after multiple successes
    consecutiveSuccesses++;

    if (consecutiveSuccesses >= 3 && learnedMaxSizeKB < ABSOLUTE_MAX_SIZE_KB) {
      learnedMaxSizeKB = Math.min(
        ABSOLUTE_MAX_SIZE_KB,
        learnedMaxSizeKB * SIZE_INCREASE_FACTOR,
      );
      consecutiveSuccesses = 0;

      const reason = `3 consecutive successes → increased to ${learnedMaxSizeKB.toFixed(1)}KB`;
      console.log(`[Adaptive] ${reason}`);
      onAdjustment?.(learnedMaxSizeKB, reason);
    }
  }
}

/**
 * Split blocks array into chunks that fit within size limit
 */
export function chunkBlocksBySize(
  blocks: CraftApiBlock[],
  maxSizeKB: number = learnedMaxSizeKB,
): CraftApiBlock[][] {
  const chunks: CraftApiBlock[][] = [];
  let currentChunk: CraftApiBlock[] = [];
  let currentSizeKB = 0;

  for (const block of blocks) {
    const blockSizeKB = getBlocksSizeKB([block]);

    // Single block exceeds limit - can't chunk further
    if (blockSizeKB > maxSizeKB) {
      // Finish current chunk if not empty
      if (currentChunk.length > 0) {
        chunks.push(currentChunk);
        currentChunk = [];
        currentSizeKB = 0;
      }
      // Add oversized block as its own chunk (will likely fail, but handled by retry)
      chunks.push([block]);
      console.warn(
        `[Adaptive] Single block ${blockSizeKB.toFixed(1)}KB exceeds limit ${maxSizeKB.toFixed(1)}KB`,
      );
      continue;
    }

    // Would adding this block exceed limit?
    if (currentSizeKB + blockSizeKB > maxSizeKB && currentChunk.length > 0) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentSizeKB = 0;
    }

    currentChunk.push(block);
    currentSizeKB += blockSizeKB;
  }

  // Don't forget last chunk
  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  return chunks;
}

/**
 * Send a single API request to Craft with timeout and retry
 */
async function sendRequest(
  blocks: CraftApiBlock[],
  config: CraftApiConfig,
  position: { position: string; date?: string; pageId?: string },
  retryCount: number = 0,
): Promise<CraftApiResponse> {
  const payload = { blocks, position };
  const payloadSizeKB = JSON.stringify(payload).length / 1024;
  const startTime = Date.now();

  craftMetrics.uploadAttempts++;
  craftMetrics.requestCount++;

  console.log(
    `[Craft] Sending ${blocks.length} blocks (${payloadSizeKB.toFixed(1)}KB) - attempt ${retryCount + 1}/${MAX_REQUEST_RETRIES}`,
  );

  // Create abort controller for timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    console.log(`[Craft] Request timeout after ${REQUEST_TIMEOUT_MS}ms, aborting...`);
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    // Build headers - auth is optional for public access
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };
    if (config.apiKey) {
      headers["Authorization"] = `Bearer ${config.apiKey}`;
    }

    const response = await fetch(`${config.apiEndpoint}/blocks`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const elapsed = Date.now() - startTime;
    craftMetrics.totalResponseTimeMs += elapsed;

    console.log(`[Craft] Response: ${response.status} ${response.statusText} in ${elapsed}ms`);

    if (!response.ok) {
      const errorText = await response.text();
      
      // Log detailed error information for debugging
      console.error(`[Craft] ========== API ERROR ==========`);
      console.error(`[Craft] Status: ${response.status} ${response.statusText}`);
      console.error(`[Craft] URL: ${config.apiEndpoint}/blocks`);
      console.error(`[Craft] Response Body: ${errorText || '(empty)'}`);
      console.error(`[Craft] Response Headers:`, Object.fromEntries(response.headers.entries()));
      console.error(`[Craft] ================================`);
      
      // Provide user-friendly error messages
      let userMessage = errorText || response.statusText;
      if (response.status === 404) {
        userMessage = `Craft API endpoint not found (404). The connection URL may be invalid or expired.`;
      } else if (response.status === 401) {
        userMessage = `Craft API unauthorized (401). The connection may require an API key.`;
      } else if (response.status === 403) {
        userMessage = `Craft API forbidden (403). You may not have permission to access this document.`;
      }
      
      throw new Error(`Craft API error (${response.status}): ${userMessage}`);
    }

    const result = await response.json();
    craftMetrics.uploadSuccesses++;

    return {
      success: true,
      blockIds: result.items?.map((item: { id: string }) => item.id) || [],
    };
  } catch (error) {
    clearTimeout(timeoutId);
    const elapsed = Date.now() - startTime;

    // Handle timeout errors
    if (isTimeoutError(error)) {
      craftMetrics.timeoutErrors++;
      console.error(`[Craft] Timeout after ${elapsed}ms (attempt ${retryCount + 1})`);

      // Retry with exponential backoff
      if (retryCount < MAX_REQUEST_RETRIES - 1) {
        const delay = Math.pow(2, retryCount) * 1000 + Math.random() * 500;
        console.log(`[Craft] Retrying in ${delay.toFixed(0)}ms...`);
        await new Promise(r => setTimeout(r, delay));
        return sendRequest(blocks, config, position, retryCount + 1);
      }

      craftMetrics.uploadFailures++;
      throw new Error(`Craft API timeout after ${MAX_REQUEST_RETRIES} attempts`);
    }

    // Handle 413 errors (will be caught by caller for chunk size adjustment)
    if (is413Error(error)) {
      craftMetrics.error413Count++;
      throw error;
    }

    // DON'T retry auth errors (401, 403, 404) - they won't succeed
    const errorMsg = error instanceof Error ? error.message : String(error);
    const isAuthError = errorMsg.includes('(401)') || errorMsg.includes('(403)') || errorMsg.includes('(404)');
    if (isAuthError) {
      console.error(`[Craft] Auth/endpoint error detected - NOT retrying: ${errorMsg.substring(0, 100)}`);
      craftMetrics.uploadFailures++;
      throw error;
    }

    // Retry other errors with backoff
    if (retryCount < MAX_REQUEST_RETRIES - 1) {
      const delay = Math.pow(2, retryCount) * 1000 + Math.random() * 500;
      console.log(`[Craft] Error: ${errorMsg.substring(0, 80)}, retrying in ${delay.toFixed(0)}ms...`);
      await new Promise(r => setTimeout(r, delay));
      return sendRequest(blocks, config, position, retryCount + 1);
    }

    craftMetrics.uploadFailures++;
    throw error;
  }
}

/**
 * Upload blocks with adaptive chunking and automatic retry on 413
 *
 * @param blocks - Blocks to upload
 * @param config - API configuration
 * @param position - Where to insert blocks
 * @param onProgress - Progress callback
 * @param retryCount - Internal retry counter
 */
export async function uploadWithAdaptiveRetry(
  blocks: CraftApiBlock[],
  config: AdaptiveUploadConfig,
  position: { position: string; date?: string; pageId?: string } = {
    position: "end",
  },
  retryCount: number = 0,
): Promise<CraftApiResponse> {
  const MAX_RETRIES = 3;
  const allBlockIds: string[] = [];

  // Diagnostic: Log position object to trace Documents API format
  console.log(`[AdaptiveUploader] Position:`, JSON.stringify(position));

  // Calculate if we need to chunk
  const totalSizeKB = getBlocksSizeKB(blocks);

  if (totalSizeKB <= learnedMaxSizeKB) {
    // Small enough - try single request
    try {
      const result = await sendRequest(
        blocks,
        { apiKey: config.apiKey, apiEndpoint: config.apiEndpoint },
        position,
      );
      adjustLearnedSize(true, totalSizeKB, config.onSizeAdjustment);
      config.onProgress?.({ current: 1, total: 1, section: "Complete" });
      return result;
    } catch (error) {
      if (is413Error(error) && retryCount < MAX_RETRIES) {
        adjustLearnedSize(false, totalSizeKB, config.onSizeAdjustment);
        // Retry with smaller chunks
        return uploadWithAdaptiveRetry(
          blocks,
          config,
          position,
          retryCount + 1,
        );
      }
      throw error;
    }
  }

  // Need to chunk
  const chunks = chunkBlocksBySize(blocks, learnedMaxSizeKB);
  console.log(
    `[Adaptive] Splitting ${totalSizeKB.toFixed(1)}KB into ${chunks.length} chunks (limit: ${learnedMaxSizeKB.toFixed(1)}KB)`,
  );

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const chunkSizeKB = getBlocksSizeKB(chunk);

    config.onProgress?.({
      current: i + 1,
      total: chunks.length,
      section: `Chunk ${i + 1}/${chunks.length}`,
    });

    try {
      const result = await sendRequest(
        chunk,
        { apiKey: config.apiKey, apiEndpoint: config.apiEndpoint },
        i === 0 ? position : { position: "end", pageId: allBlockIds[0] },
      );

      adjustLearnedSize(true, chunkSizeKB, config.onSizeAdjustment);
      allBlockIds.push(...(result.blockIds || []));
    } catch (error) {
      if (is413Error(error) && retryCount < MAX_RETRIES) {
        adjustLearnedSize(false, chunkSizeKB, config.onSizeAdjustment);
        // Re-chunk remaining blocks and retry
        const remaining = chunks.slice(i).flat();
        const retryResult = await uploadWithAdaptiveRetry(
          remaining,
          config,
          i === 0 ? position : { position: "end", pageId: allBlockIds[0] },
          retryCount + 1,
        );

        if (retryResult.success) {
          allBlockIds.push(...(retryResult.blockIds || []));
        }
        return { success: true, blockIds: allBlockIds };
      }

      console.error(`[Adaptive] Chunk ${i + 1} failed:`, error);
      return {
        success: false,
        blockIds: allBlockIds,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  console.log(`[Adaptive] Upload complete: ${allBlockIds.length} blocks`);
  return { success: true, blockIds: allBlockIds };
}

/**
 * Export the current learned size and metrics for testing/debugging
 */
export function getAdaptiveStats(): {
  learnedMaxSizeKB: number;
  consecutiveSuccesses: number;
  metrics: typeof craftMetrics;
} {
  return {
    learnedMaxSizeKB,
    consecutiveSuccesses,
    metrics: { ...craftMetrics },
  };
}

/**
 * Reset metrics (useful for testing)
 */
export function resetCraftMetrics(): void {
  craftMetrics.uploadAttempts = 0;
  craftMetrics.uploadSuccesses = 0;
  craftMetrics.uploadFailures = 0;
  craftMetrics.timeoutErrors = 0;
  craftMetrics.error413Count = 0;
  craftMetrics.totalResponseTimeMs = 0;
  craftMetrics.requestCount = 0;
}

/**
 * Get average response time
 */
export function getAvgResponseTime(): number {
  if (craftMetrics.requestCount === 0) return 0;
  return craftMetrics.totalResponseTimeMs / craftMetrics.requestCount;
}


