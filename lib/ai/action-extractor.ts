import { generateObject } from "ai";
import { z } from "zod";
import { createAIModel, type AIConfig } from "./provider";
import type { TranscriptSegment } from "../youtube/fetcher";
import type { TokenUsage } from "./pricing";

// Action Item Schema - optimized for YouTube video content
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

/**
 * Generate system prompt with optional language instruction
 */
function getSystemPrompt(targetLanguage?: string): string {
  const languageInstruction = targetLanguage
    ? `\n\n## LANGUAGE REQUIREMENT\n**IMPORTANT**: Generate ALL action items in ${targetLanguage}.\n- Titles MUST be in ${targetLanguage}\n- Descriptions MUST be in ${targetLanguage}\n- Do NOT use English unless the target language is English`
    : "";

  return `You are an expert at extracting actionable items from YouTube video transcripts.${languageInstruction}

## OUTPUT REQUIREMENTS
- Keep titles CONCISE (max 120 characters)
- Keep descriptions SHORT (max 80 characters) - or omit if not essential
- If an action is long, put core action in title, skip description
- Focus on the WHAT, not lengthy explanations
- Prefer fewer items with complete JSON over many items that get truncated

## What to Extract

**TASK** - Things the viewer should DO:
- "You should try X"
- "Make sure to Y"
- "Don't forget to Z"

**TIP** - Recommendations/advice given:
- "A great approach is X"
- "I recommend using Y"
- "Pro tip: Z"

**RESOURCE** - Tools/links mentioned to check out:
- "Check out X library"
- "Visit Y website"
- "Use Z tool"

**TAKEAWAY** - Key decisions/conclusions:
- "The main point is X"
- "Remember that Y"
- "The key lesson: Z"

## Rules

1. **Only extract ACTIONABLE items** - ignore general discussion
2. **Look for trigger phrases**: "you should", "try", "use", "check out", "remember to", "make sure", "don't forget", "the key is"
3. **Be specific** - include enough detail to be useful
4. **Prioritize**:
   - HIGH: Urgent, critical, or repeatedly emphasized
   - MEDIUM: Helpful but not critical
   - LOW: Nice to have, optional
5. **Include timestamps** when the item is mentioned in the video
6. **Avoid duplicates** - consolidate similar points
7. **Quality over quantity** - 3-10 high-quality items, not 20 vague ones

## What NOT to Extract
- General information without action ("the sky is blue")
- Opinions without recommendations ("I think X is cool")
- Questions without resolution ("Should we do X?")
- Historical references ("We did X last week")`;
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

export interface ActionExtractorOptions {
  maxOutputTokens?: number;
}

/**
 * Extract action items from video transcript using AI
 * @param targetLanguage - Optional language for output (e.g., "Japanese", "Spanish")
 * @param options - Optional settings (maxOutputTokens from advanced settings)
 */
export async function extractActionItems(
  transcript: TranscriptSegment[],
  videoTitle: string,
  aiConfig: AIConfig,
  targetLanguage?: string,
  options?: ActionExtractorOptions,
): Promise<{ actionItems: ActionItem[]; usage: TokenUsage }> {
  const maxOutputTokens = options?.maxOutputTokens ?? 2000;
  const model = createAIModel(aiConfig);

  // Build transcript with timestamps
  const transcriptText = transcript
    .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
    .join("\n");

  const languageNote = targetLanguage
    ? `\n\nIMPORTANT: Generate all action items in ${targetLanguage}.`
    : "";

  const prompt = `Extract actionable items from this YouTube video.

Video: "${videoTitle}"

Transcript:
${transcriptText}

Extract 3-10 action items that would be useful for someone who watched this video.${languageNote}`;

  console.log(
    `[Action Extractor] Starting with ${aiConfig.provider}${aiConfig.model ? ` (${aiConfig.model})` : ""} | mode: json`,
  );
  console.log(
    `[Action Extractor] Transcript length: ${transcriptText.length} chars`,
  );
  if (targetLanguage) {
    console.log(`[Action Extractor] Target language: ${targetLanguage}`);
  }

  try {
    const result = await generateObject({
      model,
      schema: ActionItemSchema,
      schemaName: "ActionItems",
      schemaDescription: "Actionable items extracted from video transcript",
      system: getSystemPrompt(targetLanguage),
      prompt,
      maxOutputTokens, // From advanced settings (default 2000)
      temperature: 0.3,
      maxRetries: 2,
      abortSignal: AbortSignal.timeout(45000), // 45s timeout
    });

    // Log token usage for monitoring
    const usage = result.usage as TokenUsage;
    console.log(
      `[Action Extractor] Token usage: input=${usage.inputTokens || 0}, output=${usage.outputTokens || 0}, total=${usage.totalTokens || 0}`,
    );

    // Warn if approaching token limit
    const tokenThreshold = maxOutputTokens * 0.75;
    if ((usage.outputTokens || 0) > tokenThreshold) {
      console.warn(
        `[Action Extractor] WARNING: Output tokens (${usage.outputTokens}) approaching limit of ${maxOutputTokens}`,
      );
    }

    console.log(
      `[Action Extractor] Successfully extracted ${result.object.actionItems.length} action items`,
    );

    // Log each item for debugging
    result.object.actionItems.forEach((item, i) => {
      console.log(
        `[Action Extractor] Item ${i + 1}: [${item.type}] ${item.title.slice(0, 60)}... (${item.title.length} chars)`,
      );
    });

    return {
      actionItems: result.object.actionItems,
      usage,
    };
  } catch (error) {
    console.error("[Action Extractor] Failed to extract action items:", error);

    // Log detailed error info for Zod validation errors
    if (error instanceof Error && "errors" in error) {
      console.error(
        "[Action Extractor] Zod validation errors:",
        JSON.stringify((error as Error & { errors: unknown }).errors, null, 2),
      );
    }

    throw error;
  }
}
