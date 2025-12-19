/**
 * AI Debug Utilities - Comprehensive logging and error tracking
 * for diagnosing AI failures across Gemini, OpenAI, and other providers
 */

export interface AIErrorContext {
  provider: string;
  model?: string;
  operation: string;
  promptLength?: number;
  elapsedMs?: number;
  requestId?: string;
}

export interface AIRequestDetails {
  schema?: string;
  mode?: string;
  timeout?: number;
  transcriptSegments?: number;
  transcriptChars?: number;
  tier?: string;
  approach?: string;
}

/**
 * Capture and log detailed error context for AI failures
 */
export function logAIError(error: unknown, context: AIErrorContext): void {
  const err = error as Error & {
    cause?: unknown;
    response?: { text?: string; status?: number };
    status?: number;
    code?: string;
  };

  console.error(`[AI:ERROR] ================================`);
  console.error(`[AI:ERROR] Operation: ${context.operation}`);
  console.error(`[AI:ERROR] Provider: ${context.provider}`);
  console.error(`[AI:ERROR] Model: ${context.model || "default"}`);
  if (context.requestId) {
    console.error(`[AI:ERROR] Request ID: ${context.requestId}`);
  }
  console.error(`[AI:ERROR] Prompt: ${context.promptLength || "?"} chars`);
  console.error(`[AI:ERROR] Elapsed: ${context.elapsedMs || "?"}ms`);
  console.error(`[AI:ERROR] Type: ${err?.name || "Unknown"}`);
  console.error(`[AI:ERROR] Message: ${err?.message || String(error)}`);

  if (err?.code) {
    console.error(`[AI:ERROR] Code: ${err.code}`);
  }
  if (err?.status) {
    console.error(`[AI:ERROR] HTTP Status: ${err.status}`);
  }
  if (err?.response?.status) {
    console.error(`[AI:ERROR] Response Status: ${err.response.status}`);
  }
  if (err?.cause) {
    try {
      console.error(
        `[AI:ERROR] Cause:`,
        JSON.stringify(err.cause, null, 2).slice(0, 1000),
      );
    } catch {
      console.error(`[AI:ERROR] Cause:`, String(err.cause).slice(0, 500));
    }
  }
  if (err?.response?.text) {
    console.error(
      `[AI:ERROR] Response Text: ${err.response.text.slice(0, 500)}`,
    );
  }
  if (err?.stack) {
    console.error(
      `[AI:ERROR] Stack: ${err.stack.split("\n").slice(0, 5).join("\n")}`,
    );
  }
  console.error(`[AI:ERROR] ================================`);
}

/**
 * Log AI request start - returns start time for duration tracking
 */
export function logAIRequest(
  operation: string,
  provider: string,
  model: string,
  details?: AIRequestDetails,
): number {
  const startTime = Date.now();
  console.log(`[AI:REQ] ${operation} | ${provider}/${model} | mode:json`);
  if (details) {
    const detailsStr = Object.entries(details)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");
    if (detailsStr) {
      console.log(`[AI:REQ] Details: ${detailsStr}`);
    }
  }
  return startTime;
}

/**
 * Log AI response success
 */
export function logAIResponse(
  operation: string,
  startTime: number,
  tokens?: number,
  resultPreview?: string,
): void {
  const elapsed = Date.now() - startTime;
  console.log(
    `[AI:RESP] ${operation} | ${elapsed}ms | ${tokens || "?"} tokens`,
  );
  if (resultPreview) {
    console.log(`[AI:RESP] Preview: ${resultPreview.slice(0, 150)}...`);
  }
}

/**
 * Log streaming progress (every N chunks)
 */
export function logAIStreamProgress(
  chunkCount: number,
  tldrLength: number,
  sectionsCount: number,
  logEvery: number = 5,
): void {
  if (chunkCount % logEvery === 0 || chunkCount === 1) {
    console.log(
      `[AI:STREAM] Chunk #${chunkCount}: tldr=${tldrLength} chars, sections=${sectionsCount}`,
    );
  }
}

/**
 * Log network request details (for debugging connectivity issues)
 */
export function logNetworkRequest(
  url: string,
  method: string,
  provider: string,
  payloadSize?: number,
): void {
  console.log(`[AI:NET] ${method} ${url}`);
  console.log(`[AI:NET] Provider: ${provider}`);
  if (payloadSize) {
    console.log(`[AI:NET] Payload: ${(payloadSize / 1024).toFixed(1)}KB`);
  }
}

/**
 * Log network response details
 */
export function logNetworkResponse(
  status: number,
  elapsed: number,
  responseSize?: number,
): void {
  const statusEmoji = status >= 200 && status < 300 ? "OK" : "ERR";
  console.log(`[AI:NET] Response: ${status} ${statusEmoji} in ${elapsed}ms`);
  if (responseSize) {
    console.log(
      `[AI:NET] Response Size: ${(responseSize / 1024).toFixed(1)}KB`,
    );
  }
}

/**
 * Generate a unique request ID for tracking
 */
export function generateRequestId(provider: string): string {
  return `${provider}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Log processing initialization with full context
 */
export function logProcessingInit(params: {
  requestId: string;
  provider: string;
  model?: string;
  durationMinutes: number;
  tier: string;
  approach: string;
  timeout: number;
  transcriptSegments: number;
  transcriptChars: number;
}): void {
  console.log(`[AI:INIT] ====== REQUEST ${params.requestId} ======`);
  console.log(`[AI:INIT] Provider: ${params.provider}`);
  console.log(`[AI:INIT] Model: ${params.model || "default"}`);
  console.log(`[AI:INIT] Duration: ${params.durationMinutes.toFixed(1)} min`);
  console.log(`[AI:INIT] Tier: ${params.tier} | Approach: ${params.approach}`);
  console.log(`[AI:INIT] Timeout: ${params.timeout}ms`);
  console.log(`[AI:INIT] Transcript: ${params.transcriptSegments} segments`);
  console.log(`[AI:INIT] Transcript Size: ${params.transcriptChars} chars`);
}

/**
 * Log processing completion with performance metrics
 */
export function logProcessingComplete(params: {
  requestId: string;
  provider: string;
  model?: string;
  tier: string;
  processingTime: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  sectionsCount: number;
  tldrLength: number;
}): void {
  console.log(`[AI:PERF] ====== COMPLETE ${params.requestId} ======`);
  console.log(`[AI:PERF] Provider: ${params.provider}`);
  console.log(`[AI:PERF] Model: ${params.model || "default"}`);
  console.log(`[AI:PERF] Tier: ${params.tier}`);
  console.log(`[AI:PERF] Total Time: ${params.processingTime.toFixed(1)}s`);
  console.log(`[AI:PERF] Input Tokens: ${params.inputTokens || "?"}`);
  console.log(`[AI:PERF] Output Tokens: ${params.outputTokens || "?"}`);
  console.log(`[AI:PERF] Total Tokens: ${params.totalTokens || "?"}`);
  console.log(`[AI:PERF] Sections: ${params.sectionsCount}`);
  console.log(`[AI:PERF] TLDR: ${params.tldrLength} chars`);
  console.log(`[AI:PERF] Status: SUCCESS`);
  console.log(`[AI:PERF] ==========================================`);
}

/**
 * Create a heartbeat monitor to detect stuck streams
 * Returns tick() to call on each chunk and stop() to cleanup
 */
export function createStreamHeartbeat(
  requestId: string,
  intervalMs: number = 10000,
): { tick: () => void; stop: () => void; getStats: () => { chunkCount: number; silentMs: number } } {
  let lastChunkTime = Date.now();
  let chunkCount = 0;

  const interval = setInterval(() => {
    const silentMs = Date.now() - lastChunkTime;
    console.log(
      `[AI:HEARTBEAT] ${requestId} | ${chunkCount} chunks | Silent: ${silentMs}ms`,
    );
    if (silentMs > 30000) {
      console.warn(
        `[AI:HEARTBEAT] ${requestId} POTENTIALLY STUCK - No data for 30s`,
      );
    }
  }, intervalMs);

  return {
    tick: () => {
      lastChunkTime = Date.now();
      chunkCount++;
    },
    stop: () => clearInterval(interval),
    getStats: () => ({ chunkCount, silentMs: Date.now() - lastChunkTime }),
  };
}

/**
 * Log detailed timing breakdown for performance analysis
 */
export function logTimingBreakdown(params: {
  requestId: string;
  modelInitMs: number;
  firstChunkMs: number;
  totalMs: number;
  chunkCount: number;
}): void {
  const avgInterval =
    params.chunkCount > 1
      ? ((params.totalMs - params.firstChunkMs) / (params.chunkCount - 1)).toFixed(0)
      : "N/A";

  console.log(`[AI:TIMING] ====== ${params.requestId} ======`);
  console.log(`[AI:TIMING] Model Init: ${params.modelInitMs}ms`);
  console.log(`[AI:TIMING] Time to First Chunk: ${params.firstChunkMs}ms`);
  console.log(`[AI:TIMING] Total Duration: ${params.totalMs}ms`);
  console.log(`[AI:TIMING] Chunks Received: ${params.chunkCount}`);
  console.log(`[AI:TIMING] Avg Chunk Interval: ${avgInterval}ms`);
}

/**
 * Log partial/accumulated results when a stream fails
 * Helps debug what the AI generated before the failure
 */
export function logPartialSnapshot(
  requestId: string,
  accumulated: { tldr?: string; sections?: unknown[] },
): void {
  console.error(`[AI:PARTIAL] ====== FAILURE SNAPSHOT ${requestId} ======`);
  console.error(
    `[AI:PARTIAL] TLDR: ${accumulated.tldr?.slice(0, 200) || "NONE"}${(accumulated.tldr?.length || 0) > 200 ? "..." : ""}`,
  );
  console.error(`[AI:PARTIAL] Sections Count: ${accumulated.sections?.length || 0}`);
  if (accumulated.sections && accumulated.sections.length > 0) {
    const lastSection = accumulated.sections[accumulated.sections.length - 1];
    try {
      console.error(
        `[AI:PARTIAL] Last Section: ${JSON.stringify(lastSection).slice(0, 300)}`,
      );
    } catch {
      console.error(`[AI:PARTIAL] Last Section: [Unable to stringify]`);
    }
  }
  console.error(`[AI:PARTIAL] ==========================================`);
}

/**
 * Log provider options being applied to an AI call
 */
export function logProviderOptions(
  provider: string,
  model: string,
  videoMinutes: number,
  options: unknown,
): void {
  const complexity = videoMinutes > 30 ? "COMPLEX" : "SIMPLE";
  console.log(`[AI:CONFIG] Provider: ${provider}, Model: ${model}`);
  console.log(`[AI:CONFIG] Video: ${videoMinutes.toFixed(1)}min (${complexity})`);
  if (options) {
    try {
      console.log(`[AI:CONFIG] Options: ${JSON.stringify(options)}`);
    } catch {
      console.log(`[AI:CONFIG] Options: [Unable to stringify]`);
    }
  } else {
    console.log(`[AI:CONFIG] Options: none (default)`);
  }
}
