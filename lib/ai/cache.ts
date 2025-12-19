import { get, set, del } from "idb-keyval";
import type { VideoSummary } from "./summarizer";

const CACHE_PREFIX = "yt-digest:";
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface CachedResult {
  summary: VideoSummary;
  translatedTranscript: string | null;
  timestamp: number;
  expires: number;
}

/**
 * Generate cache key from video ID and output language
 */
function getCacheKey(videoId: string, outputLanguage: string): string {
  return `${CACHE_PREFIX}${videoId}:${outputLanguage}`;
}

/**
 * Get cached AI result from IndexedDB
 * Returns null if not found or expired
 */
export async function getCachedResult(
  videoId: string,
  outputLanguage: string,
): Promise<CachedResult | null> {
  try {
    const key = getCacheKey(videoId, outputLanguage);
    const cached = await get<CachedResult>(key);

    if (!cached) return null;

    // Check expiration
    if (cached.expires < Date.now()) {
      // Clean up expired entry
      await del(key);
      return null;
    }

    console.log(`[Cache] Hit for ${videoId}:${outputLanguage}`);
    return cached;
  } catch (error) {
    console.warn("[Cache] Read error:", error);
    return null;
  }
}

/**
 * Cache AI result to IndexedDB
 */
export async function cacheResult(
  videoId: string,
  outputLanguage: string,
  summary: VideoSummary,
  translatedTranscript: string | null,
): Promise<void> {
  try {
    const key = getCacheKey(videoId, outputLanguage);
    const cached: CachedResult = {
      summary,
      translatedTranscript,
      timestamp: Date.now(),
      expires: Date.now() + CACHE_TTL,
    };

    await set(key, cached);
    console.log(`[Cache] Stored ${videoId}:${outputLanguage}`);
  } catch (error) {
    console.warn("[Cache] Write error:", error);
  }
}

/**
 * Clear all cached results (for debugging)
 */
export async function clearCache(): Promise<void> {
  // idb-keyval doesn't support prefix deletion, so this is a no-op for now
  // In production, you'd use a more sophisticated storage strategy
  console.log("[Cache] Clear not implemented - use browser DevTools");
}
