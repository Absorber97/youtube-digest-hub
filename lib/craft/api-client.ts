import { type CraftApiBlock, splitContentIntoChunks } from "./formatter";
import {
  uploadWithAdaptiveRetry,
  getLearnedChunkSize,
  getAdaptiveStats,
  type AdaptiveUploadConfig,
} from "./adaptive-uploader";

// Re-export for external access
export { getAdaptiveStats } from "./adaptive-uploader";

/**
 * Recursively ensure all blocks have markdown defined (not undefined)
 * Craft API requires markdown to be a string, even if empty
 */
function ensureMarkdown(blocks: CraftApiBlock[]): CraftApiBlock[] {
  return blocks.map(block => ({
    ...block,
    markdown: block.markdown ?? "",
    content: block.content ? ensureMarkdown(block.content) : undefined
  }));
}

/**
 * Find blocks with undefined markdown for diagnostic logging
 * Returns array of { type, path } for each problematic block
 */
function findBlocksWithUndefinedMarkdown(
  blocks: CraftApiBlock[],
  path: string = "root"
): Array<{ type: string; path: string }> {
  const results: Array<{ type: string; path: string }> = [];
  
  blocks.forEach((block, index) => {
    const currentPath = `${path}[${index}]`;
    if (block.markdown === undefined) {
      results.push({ type: block.type, path: currentPath });
    }
    if (block.content) {
      results.push(...findBlocksWithUndefinedMarkdown(block.content, `${currentPath}.content`));
    }
  });
  
  return results;
}

export interface CraftApiConfig {
  apiKey?: string; // Optional for public access
  apiEndpoint: string;
  documentId?: string; // For Documents API (multi-doc connections)
}

export interface CraftApiResponse {
  success: boolean;
  pageId?: string;
  blockIds?: string[];
  error?: string;
}

/**
 * Progress callback for chunked uploads
 */
export interface UploadProgress {
  current: number;
  total: number;
  section: string;
}

// Use learned chunk size from adaptive uploader
// Falls back to 50KB if not yet learned
const getMaxPayloadKB = () => Math.max(getLearnedChunkSize(), 50);

// Timeout per request (30 seconds)
const REQUEST_TIMEOUT_MS = 30000;
// Max retries per request  
const MAX_REQUEST_RETRIES = 3;

/**
 * Send structured blocks to Craft document
 * Uses adaptive chunking with automatic 413 retry
 * Supports both Daily Notes API (date-based) and Documents API (pageId-based)
 */
export async function sendToCraft(
  blocks: CraftApiBlock[],
  config: CraftApiConfig,
  videoTitle: string,
  onProgress?: (progress: UploadProgress) => void,
): Promise<CraftApiResponse> {
  // Validate required fields
  if (!config.apiEndpoint) {
    console.error(`[Craft] ERROR: No API endpoint provided`);
    return { success: false, error: 'No Craft API endpoint provided' };
  }

  // For Documents API, documentId is required
  if (!config.documentId) {
    console.error(`[Craft] ERROR: No document ID provided for Documents API`);
    return { success: false, error: 'No document ID provided. Select a document to save to.' };
  }

  // API key is optional (public access mode)
  const hasApiKey = !!config.apiKey;

  // Log request details for debugging
  console.log(`[Craft] ========== UPLOAD REQUEST ==========`);
  console.log(`[Craft] Auth: ${hasApiKey ? 'API Key' : 'Public'}`);
  console.log(`[Craft] Endpoint: ${config.apiEndpoint}`);
  console.log(`[Craft] Document ID: ${config.documentId}`);
  console.log(`[Craft] Video: ${videoTitle}`);

  // Diagnostic: Check for undefined markdown BEFORE sanitization
  const undefinedBlocks = findBlocksWithUndefinedMarkdown(blocks);
  if (undefinedBlocks.length > 0) {
    console.warn(`[Craft] WARNING: ${undefinedBlocks.length} blocks have undefined markdown (will be sanitized):`,
      undefinedBlocks.slice(0, 10)); // Log first 10 to avoid spam
  }

  // Sanitize blocks to ensure all have markdown defined
  const sanitizedBlocks = ensureMarkdown(blocks);

  // Use pageId for Documents API
  const position = { position: "end", pageId: config.documentId };

  const payload = JSON.stringify({
    blocks: sanitizedBlocks,
    position,
  });
  const payloadSizeKB = payload.length / 1024;

  console.log(
    `[Craft] Payload size: ${payloadSizeKB.toFixed(1)}KB (learned limit: ${getLearnedChunkSize().toFixed(1)}KB)`,
  );

  // Log block structure for debugging
  console.log(
    `[Craft] Block structure:`,
    sanitizedBlocks.map((b) => ({
      type: b.type,
      markdown: b.markdown?.substring(0, 50),
      contentLength: b.content?.length,
      nestedPages: b.content
        ?.filter((c) => c.type === "page")
        .map((p) => ({
          markdown: p.markdown?.substring(0, 60),
          innerContentLength: p.content?.length,
        })),
    })),
  );

  if (payloadSizeKB > getMaxPayloadKB()) {
    console.log(
      `[Craft] Payload exceeds ${getMaxPayloadKB()}KB, using progressive upload`,
    );
    return sendProgressively(sanitizedBlocks, config, onProgress);
  }

  // Single request for small payloads - use adaptive uploader for auto-retry
  console.log(`[Craft] Small payload - sending with adaptive retry`);

  const adaptiveConfig: AdaptiveUploadConfig = {
    apiKey: config.apiKey,
    apiEndpoint: config.apiEndpoint,
    documentId: config.documentId,
    onProgress,
    onSizeAdjustment: (newSize, reason) => {
      console.log(`[Craft] Adaptive size adjustment: ${reason}`);
    },
  };

  const result = await uploadWithAdaptiveRetry(sanitizedBlocks, adaptiveConfig, position);

  // Log metrics after upload
  const stats = getAdaptiveStats();
  console.log(`[Craft Metrics] Upload complete:`, {
    success: result.success,
    blocksCreated: result.blockIds?.length || 0,
    ...stats.metrics,
    avgResponseTimeMs: stats.metrics.requestCount > 0 
      ? Math.round(stats.metrics.totalResponseTimeMs / stats.metrics.requestCount) 
      : 0,
    learnedLimitKB: stats.learnedMaxSizeKB.toFixed(1),
  });

  return result;
}

/**
 * Progressive upload for large payloads
 * 1. Split content into chunks (summary, transcripts)
 * 2. Upload chunks, tracking card IDs by type
 * 3. Route each chunk to correct parent (video card, transcript card, etc.)
 */
async function sendProgressively(
  blocks: CraftApiBlock[],
  config: CraftApiConfig,
  onProgress?: (progress: UploadProgress) => void,
): Promise<CraftApiResponse> {
  try {
    const cardBlock = blocks[0];
    if (!cardBlock || cardBlock.type !== "page" || !cardBlock.content) {
      console.log(
        "[Craft] Cannot chunk: unexpected block structure, trying single request",
      );
      onProgress?.({ current: 1, total: 1, section: "Complete note" });
      return sendSingleRequest(blocks, config);
    }

    // Split content into uploadable chunks
    const chunks = splitContentIntoChunks(cardBlock);
    const allBlockIds: string[] = [];

    // Track card IDs by type for proper routing
    const cardIds: Record<string, string> = {};

    // Log chunk sizes for debugging
    console.log(`[Craft] Progressive upload: ${chunks.length} chunks`);
    chunks.forEach((chunk, i) => {
      const size = chunk.block
        ? JSON.stringify(chunk.block).length / 1024
        : JSON.stringify(chunk.blocks).length / 1024;
      console.log(
        `[Craft] Chunk ${i + 1}: ${chunk.label} [${chunk.chunkType}${chunk.isFirstOfType ? ", creates card" : ""}] (${size.toFixed(1)}KB)`,
      );
    });

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      onProgress?.({
        current: i + 1,
        total: chunks.length,
        section: chunk.label,
      });

      console.log(
        `[Craft] Uploading chunk ${i + 1}/${chunks.length}: ${chunk.label}`,
      );

      if (chunk.isFirstOfType && chunk.block) {
        // This chunk creates a new card - determine where to place it
        let position: { position: string; date?: string; pageId?: string };

        if (chunk.chunkType === "video") {
          // Video card goes to the target document (Documents API)
          position = { position: "end", pageId: config.documentId };
        } else {
          // Transcript/translated cards go inside video card
          const videoCardId = cardIds["video"];
          if (!videoCardId) {
            console.error(
              `[Craft] No video card ID available for ${chunk.chunkType} chunk`,
            );
            continue;
          }
          position = { position: "end", pageId: videoCardId };
        }

        const result = await sendSingleRequest([chunk.block], config, position);

        if (result.success && result.blockIds?.[0]) {
          cardIds[chunk.chunkType] = result.blockIds[0];
          allBlockIds.push(...(result.blockIds || []));
          console.log(
            `[Craft] Created ${chunk.chunkType} card: ${result.blockIds[0]}`,
          );
        } else {
          console.warn(
            `[Craft] Failed to create ${chunk.chunkType} card:`,
            result.error,
          );

          // Try to recover card ID (card may have been created server-side despite timeout)
          if (chunk.chunkType !== "video" && cardIds["video"]) {
            const titlePattern = getTitlePatternForChunkType(chunk.chunkType);
            if (titlePattern) {
              console.log(
                `[Craft] Attempting to recover ${chunk.chunkType} card ID...`,
              );
              const recoveredId = await findChildCardByTitle(
                config,
                cardIds["video"],
                titlePattern,
              );
              if (recoveredId) {
                cardIds[chunk.chunkType] = recoveredId;
                console.log(
                  `[Craft] Recovered ${chunk.chunkType} card ID: ${recoveredId}`,
                );
              }
            }
          }

          if (chunk.chunkType === "video") {
            // Can't continue without video card
            return result;
          }
        }
      } else if (chunk.blocks && chunk.blocks.length > 0) {
        // This chunk appends content to an existing card
        let parentId: string | undefined = cardIds[chunk.chunkType];

        // If parent ID missing, try to recover it
        if (!parentId && cardIds["video"]) {
          const titlePattern = getTitlePatternForChunkType(chunk.chunkType);
          if (titlePattern) {
            console.log(
              `[Craft] Parent ID missing for ${chunk.label}, attempting recovery...`,
            );
            const recoveredId = await findChildCardByTitle(
              config,
              cardIds["video"],
              titlePattern,
            );
            if (recoveredId) {
              parentId = recoveredId;
              cardIds[chunk.chunkType] = recoveredId; // Cache for future chunks
              console.log(
                `[Craft] Recovered ${chunk.chunkType} card ID for continuation: ${recoveredId}`,
              );
            }
          }
        }

        if (!parentId) {
          console.warn(
            `[Craft] SKIPPING ${chunk.label}: could not find or recover parent ${chunk.chunkType} card`,
          );
          continue;
        }

        console.log(
          `[Craft] Routing ${chunk.label} to pageId=${parentId} (${chunk.chunkType} card)`,
        );

        const appendResult = await sendSingleRequest(chunk.blocks, config, {
          position: "end",
          pageId: parentId,
        });

        if (appendResult.success) {
          allBlockIds.push(...(appendResult.blockIds || []));
          console.log(
            `[Craft] Appended ${chunk.blocks.length} blocks to ${chunk.chunkType} card`,
          );
        } else {
          console.warn(
            `[Craft] Chunk ${i + 1} (${chunk.label}) failed:`,
            appendResult.error,
          );
        }
      } else {
        console.log(`[Craft] Skipping empty chunk: ${chunk.label}`);
      }
    }

    console.log(
      `[Craft] Progressive upload complete: ${allBlockIds.length} blocks`,
    );

    return {
      success: true,
      blockIds: allBlockIds,
    };
  } catch (error: unknown) {
    console.error("[Craft] Progressive upload error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Send blocks in a single request with timeout and retry
 */
async function sendSingleRequest(
  blocks: CraftApiBlock[],
  config: CraftApiConfig,
  position: { position: string; date?: string; pageId?: string } = {
    position: "end",
  },
  retryCount: number = 0,
): Promise<CraftApiResponse> {
  try {
    // Sanitize blocks - ensure all have markdown defined (catches chunks from splitContentIntoChunks)
    const sanitizedBlocks = ensureMarkdown(blocks);
    
    const payload = { blocks: sanitizedBlocks, position };
    const payloadSize = JSON.stringify(payload).length / 1024;
    const startTime = Date.now();

    console.log(
      `[Craft] Sending ${sanitizedBlocks.length} blocks (${payloadSize.toFixed(1)}KB) to Craft API - attempt ${retryCount + 1}/${MAX_REQUEST_RETRIES}`,
    );
    console.log(`[Craft] Position:`, JSON.stringify(position));

    // Pre-send size validation
    if (payloadSize > getMaxPayloadKB()) {
      console.error(
        `[Craft] CRITICAL: Request payload too large: ${payloadSize.toFixed(1)}KB > ${getMaxPayloadKB()}KB limit`,
      );
      return {
        success: false,
        error: `Request payload too large: ${payloadSize.toFixed(1)}KB exceeds ${getMaxPayloadKB()}KB limit`,
      };
    }

    // Create abort controller for timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      console.log(`[Craft] Request timeout after ${REQUEST_TIMEOUT_MS}ms, aborting...`);
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    const response = await fetch(`${config.apiEndpoint}/blocks`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const elapsed = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Craft API error (${response.status}): ${errorText}`);
    }

    const result = await response.json();
    console.log(`[Craft] Blocks added successfully in ${elapsed}ms:`, result);

    return {
      success: true,
      blockIds: result.items?.map((item: { id: string }) => item.id) || [],
    };
  } catch (error: unknown) {
    // Handle timeout errors
    if (error instanceof Error && (error.name === 'AbortError' || error.message.includes('timeout'))) {
      console.error(`[Craft] Timeout (attempt ${retryCount + 1})`);

      // Retry with exponential backoff
      if (retryCount < MAX_REQUEST_RETRIES - 1) {
        const delay = Math.pow(2, retryCount) * 1000 + Math.random() * 500;
        console.log(`[Craft] Retrying in ${delay.toFixed(0)}ms...`);
        await new Promise(r => setTimeout(r, delay));
        return sendSingleRequest(blocks, config, position, retryCount + 1);
      }

      return {
        success: false,
        error: `Craft API timeout after ${MAX_REQUEST_RETRIES} attempts`,
      };
    }

    // Retry other errors with backoff
    if (retryCount < MAX_REQUEST_RETRIES - 1) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      const delay = Math.pow(2, retryCount) * 1000 + Math.random() * 500;
      console.log(`[Craft] Error: ${errorMsg}, retrying in ${delay.toFixed(0)}ms...`);
      await new Promise(r => setTimeout(r, delay));
      return sendSingleRequest(blocks, config, position, retryCount + 1);
    }

    console.error("[Craft] Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Get blocks from Craft for a specific date or block ID
 */
export async function getBlocks(
  config: CraftApiConfig,
  options: { date?: string; id?: string; maxDepth?: number } = {},
): Promise<CraftApiBlock | null> {
  try {
    const params = new URLSearchParams();
    if (options.date) params.set("date", options.date);
    if (options.id) params.set("id", options.id);
    if (options.maxDepth !== undefined)
      params.set("maxDepth", options.maxDepth.toString());

    const response = await fetch(`${config.apiEndpoint}/blocks?${params}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Craft API error (${response.status}): ${errorText}`);
    }

    return await response.json();
  } catch (error: unknown) {
    console.error("[Craft] Get blocks error:", error);
    return null;
  }
}

/**
 * Find a child card inside a parent by matching title pattern
 * Used to recover card IDs after timeout (card was created server-side but client didn't get ID)
 */
async function findChildCardByTitle(
  config: CraftApiConfig,
  parentId: string,
  titlePattern: string,
): Promise<string | null> {
  console.log(
    `[Craft Recovery] Searching for "${titlePattern}" inside parent ${parentId}`,
  );

  const parent = await getBlocks(config, { id: parentId, maxDepth: 1 });
  if (!parent?.content) {
    console.log(`[Craft Recovery] Parent has no content`);
    return null;
  }

  for (const block of parent.content) {
    if (block.type === "page" && block.markdown?.includes(titlePattern)) {
      // Block returned from getBlocks should have an id field
      const blockId = (block as CraftApiBlock & { id?: string }).id;
      if (blockId) {
        console.log(
          `[Craft Recovery] Found card "${titlePattern}": ${blockId}`,
        );
        return blockId;
      }
    }
  }

  console.log(`[Craft Recovery] Card "${titlePattern}" not found in parent`);
  return null;
}

/**
 * Get the title pattern for a chunk type
 */
function getTitlePatternForChunkType(chunkType: string): string {
  switch (chunkType) {
    case "transcript":
      return "Full Transcript";
    case "translated":
      return "Translated Transcript";
    default:
      return "";
  }
}
