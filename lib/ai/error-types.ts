/**
 * AI Error Classification and User-Friendly Messages
 */

export type AIErrorType =
  | "quota"
  | "rate_limit"
  | "auth"
  | "timeout"
  | "model_unavailable"
  | "parse_error"
  | "network"
  | "unknown";

export interface ClassifiedError {
  type: AIErrorType;
  message: string;
  recoverable: boolean;
  retryAfterMs?: number;
}

/**
 * Classify an error and return user-friendly message
 */
export function classifyAIError(error: unknown): ClassifiedError {
  const msg = error instanceof Error ? error.message : String(error);
  const lowerMsg = msg.toLowerCase();

  // Quota / Rate limit errors (Google, OpenAI)
  if (
    lowerMsg.includes("resource has been exhausted") ||
    lowerMsg.includes("quota") ||
    lowerMsg.includes("rate limit") ||
    lowerMsg.includes("429") ||
    lowerMsg.includes("too many requests") ||
    lowerMsg.includes("exceeded your current quota")
  ) {
    return {
      type: "quota",
      message: "API quota exceeded. Please wait 1-2 minutes and try again.",
      recoverable: true,
      retryAfterMs: 90000,
    };
  }

  // Authentication errors
  if (
    lowerMsg.includes("invalid_api_key") ||
    lowerMsg.includes("invalid api key") ||
    lowerMsg.includes("401") ||
    lowerMsg.includes("unauthorized") ||
    lowerMsg.includes("api key not valid") ||
    lowerMsg.includes("permission denied")
  ) {
    return {
      type: "auth",
      message: "Invalid API key. Please check your API key in settings.",
      recoverable: false,
    };
  }

  // Timeout errors
  if (
    lowerMsg.includes("timeout") ||
    lowerMsg.includes("etimedout") ||
    lowerMsg.includes("aborted") ||
    lowerMsg.includes("deadline exceeded")
  ) {
    return {
      type: "timeout",
      message:
        "Request timed out. Try a shorter video or increase timeout in advanced settings.",
      recoverable: true,
      retryAfterMs: 5000,
    };
  }

  // Model unavailable
  if (
    lowerMsg.includes("model") &&
    (lowerMsg.includes("overload") ||
      lowerMsg.includes("unavailable") ||
      lowerMsg.includes("not found"))
  ) {
    return {
      type: "model_unavailable",
      message: "AI model is unavailable. Try a different model or wait a few minutes.",
      recoverable: true,
      retryAfterMs: 60000,
    };
  }

  // Parse/Schema errors
  if (
    lowerMsg.includes("parse") ||
    lowerMsg.includes("schema") ||
    lowerMsg.includes("validation")
  ) {
    return {
      type: "parse_error",
      message: "Failed to parse AI response. Please try again.",
      recoverable: true,
      retryAfterMs: 3000,
    };
  }

  // Network errors
  if (
    lowerMsg.includes("network") ||
    lowerMsg.includes("econnrefused") ||
    lowerMsg.includes("fetch failed") ||
    lowerMsg.includes("connection")
  ) {
    return {
      type: "network",
      message: "Network error. Please check your connection and try again.",
      recoverable: true,
      retryAfterMs: 5000,
    };
  }

  // Unknown error - truncate message for display
  const truncatedMsg = msg.length > 100 ? msg.slice(0, 100) + "..." : msg;
  return {
    type: "unknown",
    message: `Processing failed: ${truncatedMsg}`,
    recoverable: false,
  };
}

/**
 * Extract retry-after value from error if available
 */
export function extractRetryAfter(error: unknown): number | undefined {
  const msg = error instanceof Error ? error.message : String(error);

  // Look for "retry in X.XXs" pattern
  const retryMatch = msg.match(/retry in (\d+\.?\d*)s/i);
  if (retryMatch) {
    return Math.ceil(parseFloat(retryMatch[1]) * 1000);
  }

  // Look for "X seconds" pattern
  const secondsMatch = msg.match(/(\d+)\s*seconds?/i);
  if (secondsMatch) {
    return parseInt(secondsMatch[1]) * 1000;
  }

  return undefined;
}
