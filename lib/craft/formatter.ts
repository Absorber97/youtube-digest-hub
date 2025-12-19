import type { VideoData, TranscriptSegment } from "../youtube/fetcher";
import { getLanguageByCode } from "../languages";
import type { ActionItem } from "../ai/schema";

/**
 * Craft API Block Interface - Based on actual Craft API structure
 * Extracted from user's manually created template via GET /blocks
 */
export interface CraftApiBlock {
  type: "text" | "page" | "richUrl" | "table" | "line";
  markdown?: string;

  // Text styling
  textStyle?: "h1" | "h2" | "h3" | "h4" | "body" | "caption" | "card" | "page";
  textAlignment?: "left" | "center" | "right";
  font?: "system" | "serif" | "rounded" | "mono";

  // Card/Page styling
  cardLayout?: "small" | "regular" | "large";

  // List styling
  listStyle?: "bullet" | "numbered" | "toggle" | "task" | "none";

  // Decorations (callout boxes)
  decorations?: string[];
  color?: string;

  // Indentation for nested content
  indentationLevel?: number;

  // Line separator styling
  lineStyle?: "strong" | "regular" | "light" | "pageBreak";

  // Rich URL properties (YouTube embeds)
  url?: string;
  title?: string;
  description?: string;

  // Table properties
  rows?: string[][];

  // Nested content (for page blocks)
  content?: CraftApiBlock[];
}

// Keep old interface for backwards compatibility
export type CraftBlock = CraftApiBlock;

export interface FormatterOptions {
  tldr?: string;
  aiSummary?: AISummarySection[];
  actionItems?: ActionItem[]; // Action items from AI extraction
  groupByMinutes?: number;
  includeFullTranscript?: boolean;
  outputLanguage?: string; // Language code for AI summaries (e.g., 'ko', 'ja')
  translatedTranscript?: string | null; // AI-translated full transcript
  aiFreeMode?: boolean; // Generate placeholders instead of AI content
  actionItemsEnabled?: boolean; // Show action items placeholder in aiFreeMode
  translationEnabled?: boolean; // Show translated transcript placeholder in aiFreeMode
}

export interface AISummarySection {
  title: string;
  content: string;
  timestamp?: string; // Formatted timestamp: "2:33" or "1:05:30"
  timestampSeconds?: number; // Numeric timestamp in seconds for deep linking
}

/**
 * Content chunk for progressive upload
 * Used when payload exceeds Craft API limits
 */
export interface ContentChunk {
  label: string; // "Summary & Insights", "Original Transcript", etc.
  block?: CraftApiBlock; // For first chunk (card wrapper)
  blocks?: CraftApiBlock[]; // For subsequent chunks (content only)
  chunkType: "video" | "summary" | "transcript" | "translated"; // Routing target
  isFirstOfType?: boolean; // True = creates the card, store its ID
}

// Max chunk size in KB - Craft API limit appears to be ~38KB for page blocks
// 38.7KB succeeded, 39.1KB failed - use 35KB for safety margin
const MAX_CHUNK_KB = 35;

/**
 * Split large summary content into smaller chunks
 * Groups: Metadata/TLDR, AI Sections (batched), Chapters
 */
function splitLargeSummary(
  lightContent: CraftApiBlock[],
  cardBlock: CraftApiBlock,
): ContentChunk[] {
  const chunks: ContentChunk[] = [];

  // Identify section boundaries by looking for markers
  const aiSummaryStartIdx = lightContent.findIndex(
    (b) =>
      b.markdown?.includes("## 🔮") || b.markdown?.includes("🔮 AI Summary"),
  );
  const chaptersStartIdx = lightContent.findIndex(
    (b) => b.markdown?.includes("## ⚡️") || b.markdown?.includes("⚡️ Chapters"),
  );

  // Group 1: Metadata & TLDR (everything before AI Summary)
  const metadataEnd =
    aiSummaryStartIdx > 0 ? aiSummaryStartIdx : lightContent.length;
  const metadataContent = lightContent.slice(0, metadataEnd);

  if (metadataContent.length > 0) {
    chunks.push({
      label: "Metadata & TLDR",
      block: { ...cardBlock, content: metadataContent },
      chunkType: "video",
      isFirstOfType: true,
    });
    console.log(
      `[Craft] Split: Metadata & TLDR (${metadataContent.length} blocks)`,
    );
  }

  // Group 2: AI Summary Sections (batched to stay under limit)
  if (aiSummaryStartIdx > -1) {
    const summaryEnd =
      chaptersStartIdx > aiSummaryStartIdx
        ? chaptersStartIdx
        : lightContent.length;
    const summaryContent = lightContent.slice(aiSummaryStartIdx, summaryEnd);

    // Find each section (## heading + content blocks)
    const sections: CraftApiBlock[][] = [];
    let currentSection: CraftApiBlock[] = [];

    for (const block of summaryContent) {
      // New section starts with h2 or heading marker
      if (
        block.textStyle === "h2" ||
        (block.markdown?.startsWith("## ") && currentSection.length > 0)
      ) {
        if (currentSection.length > 0) {
          sections.push(currentSection);
        }
        currentSection = [block];
      } else {
        currentSection.push(block);
      }
    }
    if (currentSection.length > 0) {
      sections.push(currentSection);
    }

    // Batch sections to stay under size limit
    let currentBatch: CraftApiBlock[] = [];
    let currentSize = 0;
    let batchNum = 1;

    for (const section of sections) {
      const sectionSize = JSON.stringify(section).length / 1024;

      if (currentSize + sectionSize > MAX_CHUNK_KB && currentBatch.length > 0) {
        chunks.push({
          label: `AI Summary (${batchNum})`,
          blocks: currentBatch,
          chunkType: "summary",
        });
        console.log(
          `[Craft] Split: AI Summary (${batchNum}) - ${currentBatch.length} blocks, ${currentSize.toFixed(1)}KB`,
        );
        currentBatch = [];
        currentSize = 0;
        batchNum++;
      }

      currentBatch.push(...section);
      currentSize += sectionSize;
    }

    if (currentBatch.length > 0) {
      const label = batchNum > 1 ? `AI Summary (${batchNum})` : "AI Summary";
      chunks.push({ label, blocks: currentBatch, chunkType: "summary" });
      console.log(
        `[Craft] Split: ${label} - ${currentBatch.length} blocks, ${currentSize.toFixed(1)}KB`,
      );
    }
  }

  // Group 3: Chapters (if exists)
  if (chaptersStartIdx > -1) {
    const chaptersContent = lightContent.slice(chaptersStartIdx);
    const chaptersSize = JSON.stringify(chaptersContent).length / 1024;

    // If chapters are small enough, send as one chunk
    if (chaptersSize <= MAX_CHUNK_KB) {
      chunks.push({
        label: "Chapters",
        blocks: chaptersContent,
        chunkType: "summary",
      });
      console.log(
        `[Craft] Split: Chapters - ${chaptersContent.length} blocks, ${chaptersSize.toFixed(1)}KB`,
      );
    } else {
      // Split chapters into batches
      let currentBatch: CraftApiBlock[] = [];
      let currentSize = 0;
      let batchNum = 1;

      for (const block of chaptersContent) {
        const blockSize = JSON.stringify(block).length / 1024;

        if (currentSize + blockSize > MAX_CHUNK_KB && currentBatch.length > 0) {
          chunks.push({
            label: `Chapters (${batchNum})`,
            blocks: currentBatch,
            chunkType: "summary",
          });
          currentBatch = [];
          currentSize = 0;
          batchNum++;
        }

        currentBatch.push(block);
        currentSize += blockSize;
      }

      if (currentBatch.length > 0) {
        const label = batchNum > 1 ? `Chapters (${batchNum})` : "Chapters";
        chunks.push({ label, blocks: currentBatch, chunkType: "summary" });
      }
    }
  }

  return chunks;
}

/**
 * Split card content into uploadable chunks
 * Separates heavy content (transcripts) from light content (summary)
 * Further splits large transcript chunks if needed
 */
export function splitContentIntoChunks(
  cardBlock: CraftApiBlock,
): ContentChunk[] {
  const content = cardBlock.content || [];
  const chunks: ContentChunk[] = [];

  console.log(
    `[Craft Chunker] Processing card with ${content.length} content blocks`,
  );

  // Find transcript section boundaries
  const transcriptIdx = content.findIndex(
    (b) =>
      b.markdown?.includes("📜 Transcript") ||
      b.markdown?.includes("📜 Full Transcript") ||
      b.markdown?.includes("📜 Translated") ||
      b.markdown?.includes("🌐 Translated"),
  );

  console.log(
    `[Craft Chunker] Transcript section starts at index: ${transcriptIdx}`,
  );

  // First chunk: Card with everything except transcripts
  const lightContent =
    transcriptIdx > -1 ? content.slice(0, transcriptIdx) : content;

  const firstBlock = { ...cardBlock, content: lightContent };
  const firstBlockSize = JSON.stringify(firstBlock).length / 1024;

  console.log(
    `[Craft Chunker] Light content (summary): ${lightContent.length} blocks, ${firstBlockSize.toFixed(1)}KB`,
  );

  // If first chunk is too large, split into multiple summary chunks
  if (firstBlockSize > MAX_CHUNK_KB) {
    console.log(
      `[Craft Chunker] First chunk too large (${firstBlockSize.toFixed(1)}KB), splitting summary content`,
    );
    const summaryChunks = splitLargeSummary(lightContent, cardBlock);
    chunks.push(...summaryChunks);
  } else {
    chunks.push({
      label: "Summary & Insights",
      block: firstBlock,
      chunkType: "video",
      isFirstOfType: true,
    });
  }

  // Additional chunks for each transcript card
  if (transcriptIdx > -1) {
    const transcriptBlocks = content.slice(transcriptIdx);
    console.log(
      `[Craft Chunker] Found ${transcriptBlocks.length} blocks in transcript section`,
    );

    for (const block of transcriptBlocks) {
      // Skip non-page blocks (separators, footers)
      if (block.type !== "page") {
        console.log(
          `[Craft Chunker] Skipping non-page block: type=${block.type}`,
        );
        continue;
      }

      const blockMarkdown = block.markdown || "";
      console.log(
        `[Craft Chunker] Checking page block: "${blockMarkdown.substring(0, 60)}..."`,
      );

      const isOriginal =
        block.markdown?.includes("📜") &&
        !block.markdown?.includes("Translated");
      const isTranslated =
        block.markdown?.includes("🌐") ||
        block.markdown?.includes("Translated");

      console.log(
        `[Craft Chunker] Detection: isOriginal=${isOriginal}, isTranslated=${isTranslated}`,
      );

      if (!isOriginal && !isTranslated) {
        console.log(`[Craft Chunker] Skipping unrecognized page block`);
        continue;
      }

      const label = isOriginal
        ? "Original Transcript"
        : "Translated Transcript";
      const chunkType = isOriginal ? "transcript" : ("translated" as const);

      // Check if transcript block is too large and needs splitting
      const blockSize = JSON.stringify(block).length / 1024;
      console.log(
        `[Craft Chunker] ${label}: ${blockSize.toFixed(1)}KB, ${block.content?.length || 0} inner blocks`,
      );

      if (
        blockSize > MAX_CHUNK_KB &&
        block.content &&
        block.content.length > 1
      ) {
        // Split transcript content into smaller chunks
        console.log(`[Craft Chunker] Splitting large ${label} into sub-chunks`);
        const subChunks = splitLargeTranscript(block, label, chunkType);
        chunks.push(...subChunks);
      } else {
        // Single chunk - creates the transcript card
        chunks.push({
          label,
          block: block, // Use block (not blocks) to trigger card creation
          chunkType,
          isFirstOfType: true,
        });
      }
    }
  }

  console.log(`[Craft Chunker] Final chunk count: ${chunks.length}`);
  chunks.forEach((c, i) => {
    const size = c.block
      ? JSON.stringify(c.block).length / 1024
      : JSON.stringify(c.blocks).length / 1024;
    console.log(
      `[Craft Chunker] Chunk ${i + 1}: ${c.label} [${c.chunkType}${c.isFirstOfType ? ", creates card" : ""}] ${size.toFixed(1)}KB`,
    );
  });

  return chunks;
}

/**
 * Split a large transcript block into smaller chunks
 * First chunk creates the card, subsequent chunks append inside it
 */
function splitLargeTranscript(
  transcriptBlock: CraftApiBlock,
  baseLabel: string,
  chunkType: "transcript" | "translated",
): ContentChunk[] {
  const content = transcriptBlock.content || [];
  const chunks: ContentChunk[] = [];
  let currentBatch: CraftApiBlock[] = [];
  let currentSize = 0;
  let chunkNum = 1;

  for (const block of content) {
    const blockSize = JSON.stringify(block).length / 1024;

    // If adding this block would exceed limit, start new chunk
    if (currentSize + blockSize > MAX_CHUNK_KB && currentBatch.length > 0) {
      if (chunkNum === 1) {
        // First chunk: create the transcript card with initial content
        chunks.push({
          label: baseLabel,
          block: { ...transcriptBlock, content: currentBatch },
          chunkType,
          isFirstOfType: true,
        });
      } else {
        // Subsequent chunks: just blocks to append inside the transcript card
        chunks.push({
          label: `${baseLabel} (cont. ${chunkNum})`,
          blocks: currentBatch,
          chunkType,
        });
      }
      currentBatch = [];
      currentSize = 0;
      chunkNum++;
    }

    currentBatch.push(block);
    currentSize += blockSize;
  }

  // Don't forget the last batch
  if (currentBatch.length > 0) {
    if (chunkNum === 1) {
      // Only one chunk needed - create the card
      chunks.push({
        label: baseLabel,
        block: { ...transcriptBlock, content: currentBatch },
        chunkType,
        isFirstOfType: true,
      });
    } else {
      // Final continuation chunk
      chunks.push({
        label: `${baseLabel} (cont. ${chunkNum})`,
        blocks: currentBatch,
        chunkType,
      });
    }
  }

  return chunks;
}

/**
 * Format video data into Craft API blocks
 * Structure matches user's manually created template exactly
 */
export function formatVideoNote(
  data: VideoData,
  options: FormatterOptions = {},
): CraftApiBlock[] {
  const {
    groupByMinutes = 5,
    includeFullTranscript = true,
    aiFreeMode = false,
  } = options;

  // Build content blocks for the main video card
  const cardContent: CraftApiBlock[] = [];

  // 1. YouTube Rich URL Embed
  cardContent.push({
    type: "richUrl",
    url: `https://youtube.com/watch?v=${data.id}`,
    title: data.title,
    description: data.description?.slice(0, 200) || "",
    markdown: `[${data.title}](https://youtube.com/watch?v=${data.id})`,
  });

  // 2. Metadata Table (with channel link if available)
  const channelCell = data.channelUrl
    ? `[${data.channel}](${data.channelUrl})`
    : data.channel;

  // Use actual YouTube upload date if available, otherwise fall back to current date
  const uploadDate =
    data.uploadDate ||
    new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  cardContent.push({
    type: "table",
    rows: [
      ["📺 Channel", channelCell],
      ["🗓️ Uploaded", uploadDate],
    ],
    markdown: `| 📺 Channel | ${channelCell} |\n| --- | --- |\n| 🗓️ Uploaded | ${uploadDate} |`,
  });

  // Get language info for display
  const outputLang = options.outputLanguage
    ? getLanguageByCode(options.outputLanguage)
    : null;
  const isNonEnglish =
    options.outputLanguage && options.outputLanguage !== "en";
  const languageLabel = outputLang
    ? `${outputLang.flag} ${outputLang.name}`
    : options.outputLanguage || "English";

  // 3. TLDR Callout (Blue box) - with language indicator if non-English
  if (aiFreeMode) {
    // AI-free mode: Show placeholder for AI to fill
    const tldrLabel = isNonEnglish ? `TLDR (${languageLabel})` : "TLDR";
    cardContent.push({
      type: "text",
      decorations: ["callout"],
      color: "#0400ff",
      markdown: `<callout>**${tldrLabel}:** [AI will fill this - 2-3 sentences with specific names/topics]</callout>`,
    });
  } else if (options.tldr) {
    const tldrHeader = isNonEnglish
      ? `**TLDR (${languageLabel}):**`
      : "**TLDR:**";
    cardContent.push({
      type: "text",
      decorations: ["callout"],
      color: "#0400ff",
      markdown: `<callout>${tldrHeader} ${options.tldr}</callout>`,
    });
  }

  // 4. AI Summary Toggle (Collapsible) - with language indicator if non-English
  if (aiFreeMode) {
    // AI-free mode: Show placeholder for AI to fill
    const summaryTitle = isNonEnglish
      ? `+ ## 🔮 AI Summary (${languageLabel})`
      : "+ ## 🔮 AI Summary";
    cardContent.push({
      type: "text",
      textStyle: "h2",
      font: "serif",
      listStyle: "toggle",
      markdown: summaryTitle,
    });
    cardContent.push({
      type: "text",
      indentationLevel: 1,
      markdown: "  [AI will fill this with 5-7 timestamped sections]",
    });
  } else if (options.aiSummary && options.aiSummary.length > 0) {
    const summaryTitle = isNonEnglish
      ? `+ ## 🔮 AI Summary (${languageLabel})`
      : "+ ## 🔮 AI Summary";
    cardContent.push({
      type: "text",
      textStyle: "h2",
      font: "serif",
      listStyle: "toggle",
      markdown: summaryTitle,
    });

    // Summary content (indented under toggle)
    for (const section of options.aiSummary) {
      // Empty line for spacing
      cardContent.push({
        type: "text",
        indentationLevel: 1,
        markdown: "  ",
      });

      // Section title (with clickable timestamp link if available)
      const titleWithTimestamp =
        section.timestamp && section.timestampSeconds != null
          ? `**${section.title}** [[${section.timestamp}]](https://youtube.com/watch?v=${data.id}&t=${section.timestampSeconds}s)`
          : `**${section.title}**`;

      cardContent.push({
        type: "text",
        indentationLevel: 1,
        markdown: `  ${titleWithTimestamp}`,
      });

      // Section content
      cardContent.push({
        type: "text",
        indentationLevel: 1,
        markdown: `  ${section.content}`,
      });
    }
  }

  // Action Items Section - right after AI Summary, before page break
  // Collapsible toggle like AI Summary
  if (aiFreeMode && options.actionItemsEnabled) {
    // AI-free mode: Show placeholder for AI to fill
    cardContent.push({
      type: "text",
      textStyle: "h2",
      font: "serif",
      listStyle: "toggle",
      markdown: "+ ## 📋 Action Items",
    });
    cardContent.push({
      type: "text",
      indentationLevel: 1,
      markdown: "  [AI will fill this with actionable tasks, tips, and resources]",
    });
  } else if (!aiFreeMode && options.actionItems && options.actionItems.length > 0) {
    // Action Items toggle header
    cardContent.push({
      type: "text",
      textStyle: "h2",
      font: "serif",
      listStyle: "toggle",
      markdown: "+ ## 📋 Action Items",
    });

    // Group by priority
    const highPriority = options.actionItems.filter(
      (item) => item.priority === "high",
    );
    const mediumPriority = options.actionItems.filter(
      (item) => item.priority === "medium",
    );
    const lowPriority = options.actionItems.filter(
      (item) => item.priority === "low",
    );

    // Render high priority first (indented under toggle)
    for (const item of highPriority) {
      const emoji = getActionItemEmoji(item.type);
      const timestampLink = item.timestamp
        ? ` [${item.timestamp}](https://youtube.com/watch?v=${data.id}&t=${parseTimestampToSeconds(
            item.timestamp,
          )}s)`
        : "";
      cardContent.push({
        type: "text",
        listStyle: "task",
        indentationLevel: 1,
        markdown: `**${emoji} ${item.title}**${timestampLink}${item.description ? ` - ${item.description}` : ""}`,
      });
    }

    // Medium priority
    for (const item of mediumPriority) {
      const emoji = getActionItemEmoji(item.type);
      const timestampLink = item.timestamp
        ? ` [${item.timestamp}](https://youtube.com/watch?v=${data.id}&t=${parseTimestampToSeconds(
            item.timestamp,
          )}s)`
        : "";
      cardContent.push({
        type: "text",
        listStyle: "task",
        indentationLevel: 1,
        markdown: `${emoji} ${item.title}${timestampLink}${item.description ? ` - ${item.description}` : ""}`,
      });
    }

    // Low priority
    for (const item of lowPriority) {
      const emoji = getActionItemEmoji(item.type);
      const timestampLink = item.timestamp
        ? ` [${item.timestamp}](https://youtube.com/watch?v=${data.id}&t=${parseTimestampToSeconds(
            item.timestamp,
          )}s)`
        : "";
      cardContent.push({
        type: "text",
        listStyle: "task",
        indentationLevel: 1,
        markdown: `${emoji} ${item.title}${timestampLink}${item.description ? ` - ${item.description}` : ""}`,
      });
    }
  }

  // Page Break Separator - after AI Summary and Action Items
  cardContent.push({
    type: "line",
    lineStyle: "pageBreak",
    markdown: "*******",
  });

  // 6. Chapters Section - ONLY show if original YouTube chapters exist
  // Don't duplicate AI sections as chapters (they're already shown above)
  if (data.chapters && data.chapters.length > 0) {
    cardContent.push({
      type: "text",
      textStyle: "h2",
      font: "serif",
      markdown: "## ⚡️ Chapters",
    });

    // Chapter items as bullet list
    for (const chapter of data.chapters) {
      cardContent.push({
        type: "text",
        listStyle: "bullet",
        markdown: `- [**${chapter.formattedTime}**](https://youtube.com/watch?v=${data.id}&t=${chapter.timestamp}s) ${chapter.title}`,
      });
    }

    // Empty line
    cardContent.push({
      type: "text",
      markdown: "",
    });
  }

  // 7. Full Transcript Card (Original Language)
  if (includeFullTranscript && data.transcript.length > 0) {
    const transcriptContent = createTranscriptContent(data, groupByMinutes);

    // Label indicates this is the original language transcript
    const transcriptLabel = isNonEnglish
      ? "📜 Full Transcript (Original Language)"
      : "📜 Full Transcript";

    cardContent.push({
      type: "page",
      textStyle: "card",
      cardLayout: "regular",
      markdown: transcriptLabel,
      content: transcriptContent,
    });
  }

  // 8. Translated Transcript Card (if different language selected)
  console.log(
    `[Format] Translated transcript check: isNonEnglish=${isNonEnglish}, hasTranslatedTranscript=${!!options.translatedTranscript}, transcriptLength=${options.translatedTranscript?.length || 0}, aiFreeMode=${aiFreeMode}, translationEnabled=${options.translationEnabled}`,
  );

  if (aiFreeMode && isNonEnglish && options.translationEnabled) {
    // AI-free mode: Show placeholder for AI to translate full transcript
    console.log(
      `[Format] Creating translated transcript PLACEHOLDER for ${languageLabel}`,
    );
    cardContent.push({
      type: "page",
      textStyle: "card",
      cardLayout: "regular",
      markdown: `📜 Translated Transcript (${languageLabel})`,
      content: [
        {
          type: "text",
          markdown: `[AI will translate the full transcript to ${languageLabel}]`,
        },
        {
          type: "text",
          markdown: "",
        },
        {
          type: "text",
          textStyle: "caption",
          markdown: `*Copy transcript from "📝 Full Transcript" above, then translate while keeping [MM:SS] timestamps and proper nouns in original form.*`,
        },
      ],
    });
  } else if (isNonEnglish && options.translatedTranscript) {
    console.log(
      `[Format] Creating translated transcript card with label: 📜 Translated Transcript (${languageLabel})`,
    );
    const translatedContent = createTranslatedTranscriptContent(
      options.translatedTranscript,
      data.id,
    );

    cardContent.push({
      type: "page",
      textStyle: "card",
      cardLayout: "regular",
      markdown: `📜 Translated Transcript (${languageLabel})`,
      content: translatedContent,
    });
    console.log(
      `[Format] Translated transcript card created with ${translatedContent.length} inner blocks`,
    );
  }

  // 9. Light Separator before footer
  cardContent.push({
    type: "line",
    lineStyle: "light",
    markdown: "****",
  });

  // 9. Footer Caption - Two lines: Craftie link + Creator credit
  cardContent.push({
    type: "text",
    textStyle: "caption",
    textAlignment: "center",
    markdown: `<caption>*Generated by [Craftie](https://craftie.tech/) on ${new Date().toLocaleString()}*</caption>`,
  });
  cardContent.push({
    type: "text",
    textStyle: "caption",
    textAlignment: "center",
    markdown: `<caption>*Creator: [Steve Oak](https://forbiddentrust.com/)*</caption>`,
  });

  // Empty trailing block
  cardContent.push({
    type: "text",
    markdown: "",
  });

  // Return the main video card with all content nested inside
  return [
    {
      type: "page",
      textStyle: "card",
      cardLayout: "large",
      markdown: `🎥 ${data.title}`,
      content: cardContent,
    },
  ];
}

/**
 * Create transcript content blocks for the transcript card
 */
function createTranscriptContent(
  data: VideoData,
  groupByMinutes: number,
): CraftApiBlock[] {
  const groups = groupTranscriptByTime(data.transcript, groupByMinutes);
  const blocks: CraftApiBlock[] = [];

  for (const group of groups) {
    const timestamp = formatTimestamp(group.startTime);

    // Timestamp heading (H3 for first, H2 for others for variety)
    blocks.push({
      type: "text",
      textStyle: group.startTime === 0 ? "h3" : "h2",
      markdown: `${group.startTime === 0 ? "###" : "##"} [${timestamp}](https://youtube.com/watch?v=${data.id}&t=${group.startTime}s)`,
    });

    // Transcript text
    const text = group.segments.map((s) => s.text).join(" ");
    blocks.push({
      type: "text",
      markdown: text,
    });

    // Page break separator between segments
    blocks.push({
      type: "line",
      lineStyle: "pageBreak",
      markdown: "*******",
    });
  }

  return blocks;
}

/**
 * Create translated transcript content blocks
 * Parses AI-generated translated transcript with timestamps
 */
function createTranslatedTranscriptContent(
  translatedText: string,
  videoId: string,
): CraftApiBlock[] {
  const blocks: CraftApiBlock[] = [];

  // Split by timestamp patterns [MM:SS] or [H:MM:SS]
  const timestampRegex = /\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g;
  const parts = translatedText.split(timestampRegex);

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (!part) continue;

    // Check if this part is a timestamp
    if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(part)) {
      // Parse timestamp to seconds
      const timeParts = part.split(":").map(Number);
      let seconds = 0;
      if (timeParts.length === 3) {
        seconds = timeParts[0] * 3600 + timeParts[1] * 60 + timeParts[2];
      } else {
        seconds = timeParts[0] * 60 + timeParts[1];
      }

      blocks.push({
        type: "text",
        textStyle: "h3",
        markdown: `### [${part}](https://youtube.com/watch?v=${videoId}&t=${seconds}s)`,
      });
    } else {
      // This is transcript text
      blocks.push({
        type: "text",
        markdown: part,
      });

      // Add separator after text blocks
      blocks.push({
        type: "line",
        lineStyle: "pageBreak",
        markdown: "*******",
      });
    }
  }

  return blocks;
}

/**
 * Group transcript segments by time intervals
 */
interface TranscriptGroup {
  startTime: number;
  segments: TranscriptSegment[];
}

function groupTranscriptByTime(
  transcript: TranscriptSegment[],
  intervalMinutes: number,
): TranscriptGroup[] {
  const intervalSeconds = intervalMinutes * 60;
  const groups: TranscriptGroup[] = [];
  let currentGroup: TranscriptGroup | null = null;

  for (const segment of transcript) {
    const groupIndex = Math.floor(segment.offset / intervalSeconds);
    const groupStartTime = groupIndex * intervalSeconds;

    if (!currentGroup || currentGroup.startTime !== groupStartTime) {
      currentGroup = { startTime: groupStartTime, segments: [] };
      groups.push(currentGroup);
    }

    currentGroup.segments.push(segment);
  }

  return groups;
}

/**
 * Format seconds to timestamp string (M:SS or H:MM:SS)
 */
export function formatTimestamp(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Format view count with K/M/B suffixes
 */
export function formatViewCount(count: number): string {
  if (count >= 1_000_000_000) {
    return `${(count / 1_000_000_000).toFixed(1)}B`;
  }
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1)}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1)}K`;
  }
  return count.toLocaleString();
}

/**
 * Metadata-only note format when transcript is not available
 * Used for languages not supported by YouTube auto-captions
 */
export interface MetadataOnlyData {
  id: string;
  title: string;
  channel: string;
  channelUrl?: string;
  duration?: string;
  originalLanguage?: string;
  originalLanguageName?: string;
}

export function formatMetadataOnlyNote(
  data: MetadataOnlyData,
): CraftApiBlock[] {
  const blocks: CraftApiBlock[] = [];
  const uploadDate = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  // 1. Title
  blocks.push({
    type: "text",
    textStyle: "h1",
    markdown: `🎥 ${data.title}`,
  });

  // 2. YouTube Embed
  blocks.push({
    type: "richUrl",
    url: `https://youtube.com/watch?v=${data.id}`,
    title: data.title,
    markdown: `[${data.title}](https://youtube.com/watch?v=${data.id})`,
  });

  // 3. Metadata Table
  const channelCell = data.channelUrl
    ? `[${data.channel}](${data.channelUrl})`
    : data.channel;

  const tableRows: string[][] = [
    ["📺 Channel", channelCell],
    ["🗓️ Added", uploadDate],
  ];

  if (data.originalLanguageName || data.originalLanguage) {
    tableRows.push([
      "🌐 Language",
      data.originalLanguageName || data.originalLanguage || "Unknown",
    ]);
  }

  if (data.duration) {
    tableRows.push(["⏱️ Duration", data.duration]);
  }

  blocks.push({
    type: "table",
    rows: tableRows,
  });

  // 4. Future scope notice (amber callout)
  blocks.push({
    type: "text",
    textStyle: "card",
    decorations: ["callout"],
    color: "#F59E0B",
    markdown: `🚀 **AI Summary Coming Soon**\n\nYouTube auto-captions for ${data.originalLanguageName || "this language"} aren't available yet. AI summaries for this language are on our roadmap!\n\n*Add your own notes below.*`,
  });

  // 5. Empty space for user notes
  blocks.push({
    type: "text",
    textStyle: "body",
    markdown: "",
  });

  // 6. Separator
  blocks.push({
    type: "line",
    lineStyle: "light",
    markdown: "****",
  });

  // 7. Footer
  blocks.push({
    type: "text",
    textStyle: "caption",
    textAlignment: "center",
    markdown: "📝 Generated by Craftie",
  });

  return blocks;
}

/**
 * Get emoji for action item type
 */
function getActionItemEmoji(type: ActionItem["type"]): string {
  switch (type) {
    case "task":
      return "✅";
    case "tip":
      return "💡";
    case "resource":
      return "🔗";
    case "takeaway":
      return "🎯";
    default:
      return "📌";
  }
}

/**
 * Parse timestamp string to seconds
 */
function parseTimestampToSeconds(timestamp: string): number {
  const parts = timestamp.split(":").map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}
