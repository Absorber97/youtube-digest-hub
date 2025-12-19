/**
 * Transcript chunking utilities for AI-free mode
 * Splits long transcripts into manageable chunks for translation
 */

import type { TranscriptSegment } from "../youtube/fetcher";

/** Default max characters per chunk (~3750 tokens) */
const DEFAULT_CHARS_PER_CHUNK = 15000;

/** Minimum video duration (seconds) to trigger chunking */
const MIN_DURATION_FOR_CHUNKING = 600; // 10 minutes

export interface TranscriptChunk {
  index: number;
  total: number;
  startTimestamp: string;
  endTimestamp: string;
  startSeconds: number;
  endSeconds: number;
  content: string;
  charCount: number;
}

/**
 * Format seconds to timestamp (MM:SS or H:MM:SS)
 */
function formatTimestamp(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Split transcript into chunks based on character limit
 * Preserves timestamp boundaries - won't split mid-segment
 */
export function splitTranscriptIntoChunks(
  transcript: TranscriptSegment[],
  maxCharsPerChunk: number = DEFAULT_CHARS_PER_CHUNK
): TranscriptChunk[] {
  if (!transcript || transcript.length === 0) {
    return [];
  }

  // Calculate total duration
  const lastSegment = transcript[transcript.length - 1];
  const totalDuration = lastSegment.offset + (lastSegment.duration || 0);

  // If video is short, return single chunk
  if (totalDuration < MIN_DURATION_FOR_CHUNKING) {
    const content = transcript
      .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
      .join("\n");

    return [
      {
        index: 1,
        total: 1,
        startTimestamp: formatTimestamp(0),
        endTimestamp: formatTimestamp(totalDuration),
        startSeconds: 0,
        endSeconds: totalDuration,
        content,
        charCount: content.length,
      },
    ];
  }

  const chunks: TranscriptChunk[] = [];
  let currentChunkSegments: TranscriptSegment[] = [];
  let currentChunkChars = 0;
  let chunkStartIndex = 0;

  for (let i = 0; i < transcript.length; i++) {
    const segment = transcript[i];
    const segmentText = `[${formatTimestamp(segment.offset)}] ${segment.text}\n`;
    const segmentChars = segmentText.length;

    // If adding this segment exceeds limit, finalize current chunk
    if (currentChunkChars + segmentChars > maxCharsPerChunk && currentChunkSegments.length > 0) {
      // Finalize current chunk
      const content = currentChunkSegments
        .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
        .join("\n");

      const firstSeg = currentChunkSegments[0];
      const lastSeg = currentChunkSegments[currentChunkSegments.length - 1];

      chunks.push({
        index: chunks.length + 1,
        total: 0, // Will update after all chunks created
        startTimestamp: formatTimestamp(firstSeg.offset),
        endTimestamp: formatTimestamp(lastSeg.offset + (lastSeg.duration || 0)),
        startSeconds: firstSeg.offset,
        endSeconds: lastSeg.offset + (lastSeg.duration || 0),
        content,
        charCount: content.length,
      });

      // Start new chunk
      currentChunkSegments = [segment];
      currentChunkChars = segmentChars;
      chunkStartIndex = i;
    } else {
      currentChunkSegments.push(segment);
      currentChunkChars += segmentChars;
    }
  }

  // Don't forget the last chunk
  if (currentChunkSegments.length > 0) {
    const content = currentChunkSegments
      .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
      .join("\n");

    const firstSeg = currentChunkSegments[0];
    const lastSeg = currentChunkSegments[currentChunkSegments.length - 1];

    chunks.push({
      index: chunks.length + 1,
      total: 0,
      startTimestamp: formatTimestamp(firstSeg.offset),
      endTimestamp: formatTimestamp(lastSeg.offset + (lastSeg.duration || 0)),
      startSeconds: firstSeg.offset,
      endSeconds: lastSeg.offset + (lastSeg.duration || 0),
      content,
      charCount: content.length,
    });
  }

  // Update total count for all chunks
  const totalChunks = chunks.length;
  chunks.forEach((chunk) => {
    chunk.total = totalChunks;
  });

  return chunks;
}

/**
 * Check if transcript needs chunking based on duration
 */
export function needsChunking(transcript: TranscriptSegment[]): boolean {
  if (!transcript || transcript.length === 0) return false;

  const lastSegment = transcript[transcript.length - 1];
  const totalDuration = lastSegment.offset + (lastSegment.duration || 0);

  return totalDuration >= MIN_DURATION_FOR_CHUNKING;
}

/**
 * Get total character count of transcript
 */
export function getTranscriptCharCount(transcript: TranscriptSegment[]): number {
  return transcript.reduce((total, seg) => {
    return total + `[${formatTimestamp(seg.offset)}] ${seg.text}\n`.length;
  }, 0);
}
