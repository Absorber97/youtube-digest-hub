/**
 * Prompt templates for AI-free mode
 * These prompts instruct users to generate content matching our exact output format
 */

import type { TranscriptChunk } from "./chunker";

export interface PromptTemplate {
  id: string;
  title: string;
  description: string;
  category: "tldr" | "summary" | "translation" | "mcp" | "mcp-summary" | "mcp-action" | "mcp-translation";
  estimatedTokens: number;
  generate: (params: PromptParams) => string;
}

export interface PromptParams {
  videoTitle: string;
  videoChannel?: string;
  duration?: string;
  transcriptExcerpt?: string; // First ~4000 chars
  fullTranscript?: string;
  targetLanguage?: string;
  targetLanguageName?: string;
  targetLanguageNative?: string;
  // MCP prompt specific
  actionItemsEnabled?: boolean;
  translationEnabled?: boolean;
  documentId?: string; // Craft document ID for precise location
  // Chunking support
  chunk?: TranscriptChunk;
}

/**
 * TL;DR Prompt Template
 * Generates 2-3 sentence summary matching our TLDR format
 */
export const TLDR_PROMPT: PromptTemplate = {
  id: "tldr",
  title: "TL;DR Summary",
  description: "Copy → Paste in ChatGPT/Claude → Get a quick 2-3 sentence summary",
  category: "tldr",
  estimatedTokens: 150,
  generate: (
    params,
  ) => `Write a 2-3 sentence TLDR summary for this YouTube video.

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
[Paste transcript here]`,
};

/**
 * AI Summary Prompt Template
 * Generates structured JSON summary matching our VideoSummarySchema
 */
export const SUMMARY_PROMPT: PromptTemplate = {
  id: "summary",
  title: "AI Summary (Structured JSON)",
  description: "Copy → Paste in AI → Get structured summary with timestamps and sections",
  category: "summary",
  estimatedTokens: 300,
  generate: (
    params,
  ) => `Analyze this YouTube video and provide a structured summary in JSON format.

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
[Paste transcript here]`,
};

/**
 * Translation Prompt Template
 * Translates transcript to target language
 */
export const TRANSLATION_PROMPT: PromptTemplate = {
  id: "translation",
  title: "Transcript Translation",
  description: "Copy → Paste in AI → Get transcript translated to your language",
  category: "translation",
  estimatedTokens: 200,
  generate: (params) => {
    const langName =
      params.targetLanguageName || params.targetLanguage || "Spanish";
    const nativeScript = params.targetLanguageNative || langName;

    return `Translate this YouTube video transcript to ${langName}.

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
[Paste transcript here]`;
  },
};

/**
 * Craft MCP Prompt Template
 * Single prompt for users with Craft MCP connected to Claude/ChatGPT
 * AI reads transcript from doc and fills placeholder sections
 */
export const CRAFT_MCP_PROMPT: PromptTemplate = {
  id: "craft-mcp",
  title: "Craft MCP Prompt",
  description: "Copy → Paste in Claude/ChatGPT with Craft MCP → Auto-fills your note",
  category: "mcp",
  estimatedTokens: 250,
  generate: (params) => {
    const langName = params.targetLanguageName || params.targetLanguage || "";
    const nativeName = params.targetLanguageNative || langName;
    
    // Build sections list dynamically with detailed format specs
    const sections: string[] = [];

    // TLDR - always present
    if (langName && langName !== "English") {
      sections.push(`• **TLDR (${langName})**: 2-3 sentences (150-250 chars) in ${nativeName} script, mention specific names/topics`);
    } else {
      sections.push("• **TLDR**: 2-3 sentences (150-250 chars) mentioning specific names/topics");
    }

    // AI Summary - always present
    if (langName && langName !== "English") {
      sections.push(`• **AI Summary (${langName})**: 5-7 sections in ${nativeName}, each with:`);
    } else {
      sections.push("• **AI Summary**: 5-7 timestamped sections, each with:");
    }
    sections.push("  - **Section Title** [MM:SS] (link to youtube.com/watch?v=VIDEO_ID&t=SECONDSs)");
    sections.push("  - 2-3 key points (150-250 chars) with specific details");

    // Action Items - when enabled
    if (params.actionItemsEnabled) {
      sections.push("• **Action Items**: 3-10 actionable items as task checkboxes:");
      sections.push("  - 🎯 **TASK**: Things viewer should do (bold = high priority)");
      sections.push("  - 💡 TIP: Recommendations/advice");
      sections.push("  - 🔗 RESOURCE: Tools/links mentioned");
      sections.push("  - ✅ TAKEAWAY: Key conclusions");
    }

    // Translated Transcript - when translation enabled
    if (params.translationEnabled && langName) {
      sections.push(`• **Translated Transcript (${langName})**: Full transcript in ${nativeName}:`);
      sections.push("  - Keep [MM:SS] timestamps in original format");
      sections.push("  - Keep proper nouns (names, brands, places) in original language");
    }

    // Build location instruction with document ID if available
    const locationHint = params.documentId
      ? `\n\nTo locate: Call GET /documents, find the document with id="${params.documentId}".`
      : "";

    return `Read my Craft document "${params.videoTitle}"${params.documentId ? ` (Document ID: ${params.documentId})` : ""} and fill the placeholder sections.${locationHint}

Find the transcript under "📝 Full Transcript" toggle.

Generate and update these sections:
${sections.join("\n")}

Look for "[AI will fill this...]" markers and replace them with generated content.
Use the Craft MCP PUT /blocks endpoint to update each section.`;
  },
};

/**
 * MCP TLDR Prompt (Focused)
 * Only handles TLDR section - matches Manual mode title
 */
export const MCP_TLDR_PROMPT: PromptTemplate = {
  id: "mcp-tldr",
  title: "TL;DR Summary",
  description: "Paste in AI with Craft MCP → Auto-fills TLDR in your note",
  category: "mcp-summary",
  estimatedTokens: 120,
  generate: (params) => {
    const langName = params.targetLanguageName || params.targetLanguage || "";
    const nativeName = params.targetLanguageNative || langName;

    let tldrInstruction: string;
    if (langName && langName !== "English") {
      tldrInstruction = `Generate the **TLDR (${langName})**: 2-3 sentences (150-250 chars) in ${nativeName} script, mention specific names/topics`;
    } else {
      tldrInstruction = "Generate the **TLDR**: 2-3 sentences (150-250 chars) mentioning specific names/topics";
    }

    const locationHint = params.documentId
      ? `\n\nTo locate: Call GET /documents, find the document with id="${params.documentId}".`
      : "";

    return `Read my Craft document "${params.videoTitle}"${params.documentId ? ` (Document ID: ${params.documentId})` : ""} and fill the TLDR section.${locationHint}

Find the transcript under "📝 Full Transcript" toggle.

${tldrInstruction}

Look for "[AI will fill this...]" marker and replace it with generated content.
Use the Craft MCP PUT /blocks endpoint to update the section.`;
  },
};

/**
 * MCP AI Summary Prompt (Focused)
 * Only handles AI Summary section - matches Manual mode title
 */
export const MCP_SUMMARY_PROMPT: PromptTemplate = {
  id: "mcp-summary",
  title: "AI Summary (Structured JSON)",
  description: "Paste in AI with Craft MCP → Auto-fills Summary sections in your note",
  category: "mcp-summary",
  estimatedTokens: 150,
  generate: (params) => {
    const langName = params.targetLanguageName || params.targetLanguage || "";
    const nativeName = params.targetLanguageNative || langName;

    let summaryInstruction: string;
    if (langName && langName !== "English") {
      summaryInstruction = `Generate the **AI Summary (${langName})**: 5-7 sections in ${nativeName}, each with:`;
    } else {
      summaryInstruction = "Generate the **AI Summary**: 5-7 timestamped sections, each with:";
    }

    const locationHint = params.documentId
      ? `\n\nTo locate: Call GET /documents, find the document with id="${params.documentId}".`
      : "";

    return `Read my Craft document "${params.videoTitle}"${params.documentId ? ` (Document ID: ${params.documentId})` : ""} and fill the AI Summary section.${locationHint}

Find the transcript under "📝 Full Transcript" toggle.

${summaryInstruction}
- **Section Title** [MM:SS] (link to youtube.com/watch?v=VIDEO_ID&t=SECONDSs)
- 2-3 key points (150-250 chars) with specific details

Look for "[AI will fill this...]" marker and replace it with generated content.
Use the Craft MCP PUT /blocks endpoint to update the section.`;
  },
};

/**
 * MCP Action Items Prompt (Focused)
 * Only handles Action Items extraction
 */
export const MCP_ACTION_ITEMS_PROMPT: PromptTemplate = {
  id: "mcp-action-items",
  title: "Action Items",
  description: "Paste in AI with Craft MCP → Auto-fills tasks and takeaways in your note",
  category: "mcp-action",
  estimatedTokens: 150,
  generate: (params) => {
    const locationHint = params.documentId
      ? `\n\nTo locate: Call GET /documents, find the document with id="${params.documentId}".`
      : "";

    return `Read my Craft document "${params.videoTitle}"${params.documentId ? ` (Document ID: ${params.documentId})` : ""} and fill the Action Items section.${locationHint}

Find the transcript under "📝 Full Transcript" toggle.

Generate and update the **Action Items** section with 3-10 actionable items as task checkboxes:
- 🎯 **TASK**: Things viewer should do (bold = high priority)
- 💡 TIP: Recommendations/advice
- 🔗 RESOURCE: Tools/links mentioned
- ✅ TAKEAWAY: Key conclusions

Look for "[AI will fill this...]" marker and replace with generated content.
Use the Craft MCP PUT /blocks endpoint to update the section.`;
  },
};

/**
 * MCP Translation Chunk Prompt (Focused)
 * Handles a single chunk of translation
 */
export const MCP_TRANSLATION_CHUNK_PROMPT: PromptTemplate = {
  id: "mcp-translation-chunk",
  title: "Translation",
  description: "Paste in AI with Craft MCP → Auto-fills translated transcript in your note",
  category: "mcp-translation",
  estimatedTokens: 180,
  generate: (params) => {
    const langName = params.targetLanguageName || params.targetLanguage || "target language";
    const nativeName = params.targetLanguageNative || langName;
    const chunk = params.chunk;

    const locationHint = params.documentId
      ? `\n\nTo locate: Call GET /documents, find the document with id="${params.documentId}".`
      : "";

    const chunkInfo = chunk
      ? `\n\nThis is Part ${chunk.index} of ${chunk.total} (timestamps ${chunk.startTimestamp} - ${chunk.endTimestamp}).`
      : "";

    return `Read my Craft document "${params.videoTitle}"${params.documentId ? ` (Document ID: ${params.documentId})` : ""} and translate the transcript to ${langName}.${locationHint}${chunkInfo}

Find the transcript under "📝 Full Transcript" toggle.

Translation rules for **Translated Transcript (${langName})** section:
- Translate to ${nativeName} script/characters
- Keep [MM:SS] timestamps in original format
- Keep proper nouns (names, brands, places) in original language
- Translate naturally and accurately

${chunk ? `Only translate the portion from [${chunk.startTimestamp}] to [${chunk.endTimestamp}].` : "Translate the full transcript."}

Use the Craft MCP PUT /blocks endpoint to update the Translated Transcript section.`;
  },
};

/**
 * Get all prompt templates
 */
export const PROMPT_TEMPLATES = [
  TLDR_PROMPT,
  SUMMARY_PROMPT,
  TRANSLATION_PROMPT,
] as const;

/**
 * Get all manual prompt templates (excludes MCP)
 */
export const MANUAL_PROMPT_TEMPLATES = [
  TLDR_PROMPT,
  SUMMARY_PROMPT,
  TRANSLATION_PROMPT,
] as const;

/**
 * Estimate tokens for a prompt
 * Rough approximation: ~4 characters = 1 token
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
