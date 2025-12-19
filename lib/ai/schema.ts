import { z } from "zod";
import type { DeepPartial } from "ai";

// Section schema - reusable across all video lengths
export const SectionSchema = z.object({
  t: z.string().describe("Section title (max 60 chars)"),
  ts: z.string().describe("Timestamp MM:SS"),
  sec: z.number().describe("Seconds from start"),
  c: z
    .string()
    .describe(
      "2-3 key points with specific details covering this section, 150-250 chars",
    ),
});

export type Section = z.infer<typeof SectionSchema>;

// Adaptive schema - AI decides section count based on content
export const AdaptiveVideoSummarySchema = z.object({
  tldr: z
    .string()
    .describe(
      "2-3 sentences (150-250 chars). Mention specific names/topics. Be informative.",
    ),
  sections: z
    .array(SectionSchema)
    .min(2)
    .max(12)
    .describe(
      "Generate 2-12 sections based on video length and content complexity. Short videos (≤15min): 3-5 sections. Medium (15-45min): 5-8 sections. Long (45-90min): 7-10 sections. Extended (90+min): 10-12 sections.",
    ),
});

export type AdaptiveVideoSummary = z.infer<typeof AdaptiveVideoSummarySchema>;

// Partial types for streaming
export type PartialVideoSummary = DeepPartial<AdaptiveVideoSummary>;
export type StreamingAiSummary = PartialVideoSummary;

// Topic extraction schema for two-pass approach (long videos)
export const TopicExtractionSchema = z.object({
  topics: z
    .array(
      z.object({
        title: z.string().describe("Topic/section title"),
        approximateTimestamp: z
          .string()
          .describe("Approximate start time MM:SS"),
        importance: z
          .enum(["key", "supporting", "detail"])
          .describe("How central is this topic to the video"),
        keyPoints: z
          .array(z.string())
          .max(3)
          .describe("1-3 bullet points about this topic"),
      }),
    )
    .min(3)
    .max(12)
    .describe("Identify main topics/sections in the video"),
});

export type TopicExtraction = z.infer<typeof TopicExtractionSchema>;

// Chunk summary schema for hierarchical approach (extended videos)
export const ChunkSummarySchema = z.object({
  chunkIndex: z.number(),
  timeRange: z.string().describe("Time range covered, e.g., '0:00-15:00'"),
  mainTopic: z.string().describe("Primary topic of this segment"),
  summary: z.string().describe("150-300 char summary of this segment"),
  keyPoints: z.array(z.string()).min(1).max(5),
});

export type ChunkSummary = z.infer<typeof ChunkSummarySchema>;

// Legacy schema for backward compatibility (fixed 5 sections)
export const VideoSummarySchema = z.object({
  tldr: z
    .string()
    .describe(
      "2-3 sentences (150-250 chars). Mention specific names/topics. Be informative.",
    ),
  sections: z
    .array(SectionSchema)
    .min(1)
    .max(5)
    .describe("5 key sections covering the main topics of the video"),
});

export type VideoSummary = z.infer<typeof VideoSummarySchema>;

// Action Item schema - for extracting actionable items from video
export const ActionItemSchema = z.object({
  actionItems: z
    .array(
      z.object({
        type: z
          .enum(["task", "tip", "resource", "takeaway"])
          .describe(
            "TASK: viewer should do this | TIP: recommendation/advice | RESOURCE: tool/link to check | TAKEAWAY: key decision/conclusion",
          ),
        title: z
          .string()
          .max(120)
          .describe("Brief action description (max 120 chars)"),
        description: z
          .string()
          .optional()
          .describe("Additional context (optional)"),
        priority: z
          .enum(["high", "medium", "low"])
          .default("medium")
          .describe("Urgency level"),
        timestamp: z
          .string()
          .optional()
          .describe("Timestamp where mentioned (MM:SS format)"),
      }),
    )
    .min(1)
    .max(10)
    .describe("Extract 3-10 actionable items from the video"),
});

export type ActionItems = z.infer<typeof ActionItemSchema>;
export type ActionItem = ActionItems["actionItems"][number];
