import type { VideoData, TranscriptSegment } from "../youtube/fetcher";
import {
  TLDR_PROMPT,
  SUMMARY_PROMPT,
  TRANSLATION_PROMPT,
  CRAFT_MCP_PROMPT,
  MCP_TLDR_PROMPT,
  MCP_SUMMARY_PROMPT,
  MCP_ACTION_ITEMS_PROMPT,
  MCP_TRANSLATION_CHUNK_PROMPT,
  estimateTokens,
  type PromptParams,
} from "./templates";
import { splitTranscriptIntoChunks, type TranscriptChunk } from "./chunker";
import { getLanguageByCode } from "../languages";

export interface GeneratedPrompt {
  id: string;
  title: string;
  description: string;
  content: string;
  estimatedTokens: number;
  category?: "mcp" | "mcp-summary" | "mcp-action" | "mcp-translation" | "manual";
  // Chunk metadata for translation prompts
  chunkInfo?: {
    index: number;
    total: number;
    startTimestamp: string;
    endTimestamp: string;
  };
}

export interface CopyPromptsOptions {
  aiSummaryEnabled?: boolean; // Controls TLDR + AI Summary generation
  actionItemsEnabled?: boolean;
  translationEnabled?: boolean;
  targetLanguageCode?: string;
  documentId?: string; // Craft document ID for precise location
}

/**
 * Generate focused MCP prompts for AI-free mode
 * Returns array of prompts based on enabled features
 */
export function generateMcpPrompts(
  videoData: VideoData,
  transcript: TranscriptSegment[],
  options: CopyPromptsOptions = {},
): GeneratedPrompt[] {
  const langInfo = options.targetLanguageCode
    ? getLanguageByCode(options.targetLanguageCode)
    : null;

  const baseParams: PromptParams = {
    videoTitle: videoData.title,
    videoChannel: videoData.channel,
    duration: videoData.duration,
    targetLanguage: options.targetLanguageCode,
    targetLanguageName: langInfo?.name,
    targetLanguageNative: langInfo?.native,
    documentId: options.documentId,
  };

  const prompts: GeneratedPrompt[] = [];

  // 1. TLDR (conditional based on aiSummaryEnabled)
  if (options.aiSummaryEnabled !== false) {
    const tldrContent = MCP_TLDR_PROMPT.generate(baseParams);
    prompts.push({
      id: MCP_TLDR_PROMPT.id,
      title: MCP_TLDR_PROMPT.title,
      description: MCP_TLDR_PROMPT.description,
      content: tldrContent,
      estimatedTokens: estimateTokens(tldrContent),
      category: "mcp-summary",
    });

    // 2. AI Summary (also conditional based on aiSummaryEnabled)
    const summaryContent = MCP_SUMMARY_PROMPT.generate(baseParams);
    prompts.push({
      id: MCP_SUMMARY_PROMPT.id,
      title: MCP_SUMMARY_PROMPT.title,
      description: MCP_SUMMARY_PROMPT.description,
      content: summaryContent,
      estimatedTokens: estimateTokens(summaryContent),
      category: "mcp-summary",
    });
  }

  // 3. Action Items (if enabled)
  if (options.actionItemsEnabled) {
    const actionContent = MCP_ACTION_ITEMS_PROMPT.generate(baseParams);
    prompts.push({
      id: MCP_ACTION_ITEMS_PROMPT.id,
      title: MCP_ACTION_ITEMS_PROMPT.title,
      description: MCP_ACTION_ITEMS_PROMPT.description,
      content: actionContent,
      estimatedTokens: estimateTokens(actionContent),
      category: "mcp-action",
    });
  }

  // 4. Translation (if enabled) - with chunking for long videos
  if (options.translationEnabled && options.targetLanguageCode && options.targetLanguageCode !== "en") {
    const chunks = splitTranscriptIntoChunks(transcript);

    chunks.forEach((chunk) => {
      const chunkParams: PromptParams = {
        ...baseParams,
        chunk,
      };

      const translationContent = MCP_TRANSLATION_CHUNK_PROMPT.generate(chunkParams);
      const isMultiChunk = chunks.length > 1;

      prompts.push({
        id: `${MCP_TRANSLATION_CHUNK_PROMPT.id}-${chunk.index}`,
        title: isMultiChunk
          ? `${langInfo?.name || "Translation"} (Part ${chunk.index}/${chunk.total})`
          : `${langInfo?.name || "Translation"}`,
        description: isMultiChunk
          ? `Translate ${chunk.startTimestamp} - ${chunk.endTimestamp}`
          : MCP_TRANSLATION_CHUNK_PROMPT.description,
        content: translationContent,
        estimatedTokens: estimateTokens(translationContent),
        category: "mcp-translation",
        chunkInfo: {
          index: chunk.index,
          total: chunk.total,
          startTimestamp: chunk.startTimestamp,
          endTimestamp: chunk.endTimestamp,
        },
      });
    });
  }

  return prompts;
}

/**
 * Generate Craft MCP prompt for AI-free mode (LEGACY - single unified prompt)
 * Kept for backwards compatibility
 */
export function generateCraftMcpPrompt(
  videoData: VideoData,
  options: CopyPromptsOptions = {},
): GeneratedPrompt {
  const langInfo = options.targetLanguageCode
    ? getLanguageByCode(options.targetLanguageCode)
    : null;

  const params: PromptParams = {
    videoTitle: videoData.title,
    videoChannel: videoData.channel,
    duration: videoData.duration,
    actionItemsEnabled: options.actionItemsEnabled,
    translationEnabled: options.translationEnabled && !!options.targetLanguageCode,
    targetLanguage: options.targetLanguageCode,
    targetLanguageName: langInfo?.name,
    targetLanguageNative: langInfo?.native,
    documentId: options.documentId,
  };

  const content = CRAFT_MCP_PROMPT.generate(params);

  return {
    id: CRAFT_MCP_PROMPT.id,
    title: CRAFT_MCP_PROMPT.title,
    description: CRAFT_MCP_PROMPT.description,
    content,
    estimatedTokens: estimateTokens(content),
    category: "mcp",
  };
}

/**
 * Generate copyable prompts for AI-free mode (manual copy-paste)
 * Now embeds actual transcript in prompts
 */
export function generateManualPrompts(
  videoData: VideoData,
  transcript: TranscriptSegment[],
  options: CopyPromptsOptions = {},
): GeneratedPrompt[] {
  const langInfo = options.targetLanguageCode
    ? getLanguageByCode(options.targetLanguageCode)
    : null;

  // Build transcript text
  const transcriptText = transcript
    .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
    .join("\n");

  const transcriptExcerpt = transcriptText.slice(0, 4000); // First 4000 chars for TLDR

  const baseParams: PromptParams = {
    videoTitle: videoData.title,
    videoChannel: videoData.channel,
    duration: videoData.duration,
    transcriptExcerpt,
    fullTranscript: transcriptText,
    targetLanguage: options.targetLanguageCode,
    targetLanguageName: langInfo?.name,
    targetLanguageNative: langInfo?.native,
  };

  const prompts: GeneratedPrompt[] = [];

  // 1. TL;DR + AI Summary (conditional based on aiSummaryEnabled)
  if (options.aiSummaryEnabled !== false) {
    // TL;DR Prompt with embedded transcript
    const tldrContent = generateTldrWithTranscript(baseParams, transcriptExcerpt);
    prompts.push({
      id: TLDR_PROMPT.id,
      title: TLDR_PROMPT.title,
      description: TLDR_PROMPT.description,
      content: tldrContent,
      estimatedTokens: estimateTokens(tldrContent),
      category: "manual",
    });

    // AI Summary Prompt with embedded transcript
    const summaryContent = generateSummaryWithTranscript(baseParams, transcriptText);
    prompts.push({
      id: SUMMARY_PROMPT.id,
      title: SUMMARY_PROMPT.title,
      description: SUMMARY_PROMPT.description,
      content: summaryContent,
      estimatedTokens: estimateTokens(summaryContent),
      category: "manual",
    });
  }

  // 2. Action Items (if enabled)
  if (options.actionItemsEnabled) {
    const actionItemsContent = generateActionItemsWithTranscript(baseParams, transcriptText);
    prompts.push({
      id: "action-items",
      title: "Action Items",
      description: "Copy → Paste in AI → Get tasks, tips, and takeaways from the video",
      content: actionItemsContent,
      estimatedTokens: estimateTokens(actionItemsContent),
      category: "manual",
    });
  }

  // 3. Translation Prompts (with chunking for long videos)
  if (options.translationEnabled && options.targetLanguageCode && options.targetLanguageCode !== "en") {
    const chunks = splitTranscriptIntoChunks(transcript);

    chunks.forEach((chunk) => {
      const translationContent = generateTranslationWithTranscript(
        baseParams,
        chunk,
        langInfo?.name || options.targetLanguageCode || "target language",
        langInfo?.native || langInfo?.name || options.targetLanguageCode || "target language"
      );

      const isMultiChunk = chunks.length > 1;

      prompts.push({
        id: `${TRANSLATION_PROMPT.id}-${chunk.index}`,
        title: isMultiChunk
          ? `${langInfo?.name || "Translation"} (Part ${chunk.index}/${chunk.total})`
          : `${langInfo?.name || "Translation"}`,
        description: isMultiChunk
          ? `Translate ${chunk.startTimestamp} - ${chunk.endTimestamp}`
          : TRANSLATION_PROMPT.description,
        content: translationContent,
        estimatedTokens: estimateTokens(translationContent),
        category: "manual",
        chunkInfo: {
          index: chunk.index,
          total: chunk.total,
          startTimestamp: chunk.startTimestamp,
          endTimestamp: chunk.endTimestamp,
        },
      });
    });
  }

  return prompts;
}

/**
 * Generate TLDR prompt (no embedded transcript - user pastes separately)
 */
function generateTldrWithTranscript(params: PromptParams, _transcript: string): string {
  return `Write a 2-3 sentence TLDR summary for this YouTube video.

Video Title: "${params.videoTitle}"
${params.videoChannel ? `Channel: ${params.videoChannel}` : ""}
${params.duration ? `Duration: ${params.duration}` : ""}

Requirements:
- Exactly 2-3 sentences (150-250 characters total)
- Mention specific names, topics, or key points
- Be concise and informative
- Do NOT include any formatting - just plain text

---
TRANSCRIPT:
[Paste the transcript from your Craft document here]`;
}

/**
 * Generate Summary prompt (no embedded transcript - user pastes separately)
 */
function generateSummaryWithTranscript(params: PromptParams, _transcript: string): string {
  return `Analyze this YouTube video and provide a structured summary in JSON format.

Video Title: "${params.videoTitle}"
${params.videoChannel ? `Channel: ${params.videoChannel}` : ""}
${params.duration ? `Duration: ${params.duration}` : ""}

OUTPUT FORMAT (JSON):

Return ONLY valid JSON in this exact structure:

{
  "tldr": "2-3 sentences summarizing the video (150-250 chars)",
  "sections": [
    {
      "t": "Section title (max 60 chars)",
      "ts": "Timestamp MM:SS",
      "sec": 123,
      "c": "2-3 key points with specific details (150-250 chars)"
    }
  ]
}

Requirements:
- Generate exactly 5 sections covering the main topics
- Mention specific names, topics, companies, products
- Each section needs substantial detail (150-250 chars)
- Do NOT use lazy phrases like "covered in this segment"

---
TRANSCRIPT:
[Paste the transcript from your Craft document here]`;
}

/**
 * Generate Action Items prompt (no embedded transcript - user pastes separately)
 */
function generateActionItemsWithTranscript(params: PromptParams, _transcript: string): string {
  return `Extract actionable items from this YouTube video.

Video Title: "${params.videoTitle}"
${params.videoChannel ? `Channel: ${params.videoChannel}` : ""}
${params.duration ? `Duration: ${params.duration}` : ""}

Instructions:
1. List any actionable items, recommendations, or calls-to-action mentioned
2. Format as a numbered list with clear, concise points
3. Include timestamps [MM:SS] when specific actions are mentioned
4. Focus on practical takeaways the viewer can implement
5. If no clear action items exist, note "No specific action items identified"

Output Format:
1. [00:00] Action item description...
2. [02:15] Another action item...

---
TRANSCRIPT:
[Paste the transcript from your Craft document here]`;
}

/**
 * Generate Translation prompt (no embedded transcript - user pastes separately)
 */
function generateTranslationWithTranscript(
  params: PromptParams,
  chunk: TranscriptChunk,
  langName: string,
  nativeScript: string
): string {
  const isMultiChunk = chunk.total > 1;
  const chunkHeader = isMultiChunk
    ? `\n\nThis is Part ${chunk.index} of ${chunk.total} (timestamps ${chunk.startTimestamp} - ${chunk.endTimestamp}).`
    : "";

  return `Translate this YouTube video transcript to ${langName}.${chunkHeader}

Video Title: "${params.videoTitle}"
${params.videoChannel ? `Channel: ${params.videoChannel}` : ""}

Translation Rules:
1. Translate ALL content accurately and naturally
2. Use ${nativeScript} script/characters for output
3. Keep proper nouns (names, brands) in ORIGINAL form
4. Preserve timestamp markers [MM:SS] exactly
5. Output ONLY the translation - no notes

Format with timestamps preserved:
[00:00] Translated text...
[02:33] More translated text...

---
TRANSCRIPT:
[Paste the transcript from your Craft document here]${isMultiChunk ? `\n(Only paste timestamps ${chunk.startTimestamp} - ${chunk.endTimestamp})` : ''}`;
}

/**
 * Generate all copyable prompts for AI-free mode
 * Returns both MCP prompts (array) and manual prompts
 */
export function generateCopyPrompts(
  videoData: VideoData,
  transcript: TranscriptSegment[],
  options: CopyPromptsOptions = {},
): { mcpPrompts: GeneratedPrompt[]; manualPrompts: GeneratedPrompt[]; mcpPrompt?: GeneratedPrompt } {
  const mcpPrompts = generateMcpPrompts(videoData, transcript, options);
  const manualPrompts = generateManualPrompts(videoData, transcript, options);
  
  // Legacy: also include single unified MCP prompt for backwards compatibility
  const mcpPrompt = generateCraftMcpPrompt(videoData, options);

  return { mcpPrompts, manualPrompts, mcpPrompt };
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
