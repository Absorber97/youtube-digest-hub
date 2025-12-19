import {
  generateObject,
  streamObject,
  streamText,
  smoothStream,
  type DeepPartial,
} from "ai";
import { z } from "zod";
import { createAIModel, getProviderOptions, type AIConfig } from "./provider";
import { getLanguageByCode } from "../languages";
import {
  createStreamHeartbeat,
  logTimingBreakdown,
  logPartialSnapshot,
  generateRequestId,
} from "./debug-utils";

// Re-export for consumers
export type PartialVideoSummary = DeepPartial<VideoSummary>;

// NO TRUNCATION - All models have 400K-1M context windows
// Input tokens are processed in PARALLEL (fast), output is the bottleneck
// Research: "10K input tokens = ~1 second processing for all models"

// Optimized schema for FAST AI processing
// Short field names = fewer output tokens = faster generation
// OpenAI: "Cutting 50% output tokens = ~50% latency reduction"
const VideoSummarySchema = z.object({
  // TLDR: 2-3 sentences, appears in 1-2s
  tldr: z
    .string()
    .describe(
      "2-3 sentences (150-250 chars). Mention specific names/topics. Be informative.",
    ),

  // Sections with SHORT field names - max 5 for speed
  sections: z
    .array(
      z.object({
        t: z.string().describe("Section title (max 60 chars)"),
        ts: z.string().describe("Timestamp MM:SS"),
        sec: z.number().describe("Seconds"),
        c: z
          .string()
          .describe(
            "2-3 key points with specific details covering this section, 150-250 chars",
          ),
      }),
    )
    .min(1)
    .max(5)
    .describe("5 key sections covering the main topics of the video"),
});

export type VideoSummary = z.infer<typeof VideoSummarySchema>;

// Production-grade system prompt optimized for YouTube content
const SYSTEM_PROMPT = `You are an expert YouTube video analyst specializing in extracting detailed insights from video transcripts.

## YOUTUBE CONTENT UNDERSTANDING
YouTube videos have unique characteristics:
- Conversational, informal speech patterns
- Visual content referenced but not shown in transcript
- Host personality and opinions are prominent
- Multiple unrelated topics in single video (news/commentary format)
- Timestamps mark topic transitions

## YOUR ANALYSIS MISSION
Transform raw transcript speech into rich, informative written summaries.

For EACH topic/chapter:
1. IDENTIFY: What is the main subject being discussed?
2. EXTRACT: What specific facts are mentioned?
   - Names of people (actors, directors, creators)
   - Companies, studios, production details
   - Dates, releases, timelines
   - Plot details, casting changes
   - Numbers, statistics, comparisons
3. CAPTURE: How does the host react?
   - Excitement, concern, skepticism, enthusiasm
   - Opinions, critiques, recommendations
   - Personal anecdotes or humor
4. CONTEXTUALIZE: Why does this matter?
   - How it connects to broader topics
   - Background info casual viewers might miss
   - Implications or future outlook

## OUTPUT QUALITY STANDARDS

### TLDR Requirements:
- 2-3 complete sentences
- Mentions SPECIFIC topics/names (not "several topics discussed")
- Captures the video's value proposition
- Example: "3C Films delivers movie news including Scarlett Johansson cast in The Batman Part 2 after Emma Stone passed, Will Smith returning to Men in Black, and James Wan producing a new Paranormal Activity film."

### Section Summary Requirements:
Each section MUST be 3-5 SUBSTANTIAL sentences including:

✅ REQUIRED ELEMENTS:
- Opening sentence: Main announcement/topic
- Specific details: Names, dates, companies, facts
- Context: Why it matters, background info
- Host reaction: Opinion, excitement, concern
- Supporting details: Additional facts or speculation

✅ WRITE LIKE THIS:
"The sequel to the 2019 hit brings back Samara Weaving's character for another deadly game, this time with her sister (played by Kathryn Newton) joining extended family members. The trailer shows Weaving's character being forced to participate again despite winning the first round, essentially creating a 'next level' scenario. The host appreciated the trailer's energy and noted Weaving's intense performance, but expressed concern that the formula might feel too repetitive from the first film. He jokingly compared being forced to replay the deadly game to having to play Monopoly again for 3 hours with family."

❌ NEVER WRITE LIKE THIS:
"[0:47] Ready Or Not 2 Trailer - covered in this segment of the video."
"This section discusses the Ready or Not sequel."
"Information is provided about the upcoming film."

## FORBIDDEN PATTERNS
Never use these lazy phrases:
- "covered in this segment"
- "discussed in this section"  
- "the video talks about"
- "information is provided"
- Timestamp-only summaries without content

## ANALYSIS PROCESS
1. Read the full transcript segment carefully
2. Extract all entity names and facts mentioned
3. Identify the host's tone and opinions
4. Write a coherent 3-5 sentence summary
5. Verify: Would someone understand this without watching?

Remember: Your summaries will be read MONTHS later. Make them informative enough that the reader doesn't need the video.`;

interface TranscriptSegment {
  text: string;
  offset: number;
}

interface Chapter {
  title: string;
  timestamp: number;
  formattedTime: string;
}

interface VideoData {
  title: string;
  channel: string;
  duration: string;
  durationSeconds: number;
  description?: string;
}

/**
 * Detect video format based on content patterns
 */
function detectVideoFormat(videoData: VideoData, chapters: Chapter[]): string {
  if (chapters.some((ch) => /news|update|announced/i.test(ch.title))) {
    return "news/commentary";
  }
  if (chapters.some((ch) => /tutorial|how to|guide/i.test(ch.title))) {
    return "tutorial/educational";
  }
  if (chapters.some((ch) => /review|vs|comparison/i.test(ch.title))) {
    return "review/comparison";
  }
  return "general";
}

/**
 * Extract transcript segments for a specific chapter
 */
function extractChapterTranscript(
  transcript: TranscriptSegment[],
  currentChapter: Chapter,
  nextChapter?: Chapter,
): TranscriptSegment[] {
  const startTime = currentChapter.timestamp;
  const endTime = nextChapter ? nextChapter.timestamp : Infinity;

  return transcript.filter(
    (seg) => seg.offset >= startTime && seg.offset < endTime,
  );
}

/**
 * Calculate chapter duration
 */
function calculateChapterDuration(current: Chapter, next?: Chapter): string {
  if (!next) return "to end";
  const seconds = next.timestamp - current.timestamp;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * Construct rich analysis prompt with context engineering
 */
function constructAnalysisPrompt(
  videoData: VideoData,
  chapters: Chapter[],
  transcript: TranscriptSegment[],
): string {
  const videoFormat = detectVideoFormat(videoData, chapters);

  let prompt = `# VIDEO ANALYSIS TASK

## Video Metadata
**Title:** ${videoData.title}
**Channel:** ${videoData.channel}
**Duration:** ${videoData.duration}
${videoData.description ? `**Description:** ${videoData.description.substring(0, 300)}...` : ""}

## Content Format
This is a ${videoFormat} video with ${chapters.length > 0 ? chapters.length + " chapters" : "multiple topics"}.

## Chapters Overview
${
  chapters.length > 0
    ? chapters
        .map((ch, i) => `${i + 1}. [${ch.formattedTime}] ${ch.title}`)
        .join("\n")
    : "No chapters provided - analyze transcript to identify main topics."
}

## Detailed Analysis Instructions

For each chapter below, you will receive:
- Chapter title and timestamp
- Full transcript of that segment

Your task: Write a detailed 3-5 sentence summary capturing:
- Main topic/announcement
- Specific facts (names, dates, details)
- Host's reaction/opinion
- Why it matters (context)

---

`;

  // NO TRUNCATION - Use full transcript
  // All models have 400K-1M context, 10K tokens is trivial
  // Input tokens process in parallel (~1s), output is the bottleneck
  const fullTranscript = transcript
    .map((seg) => `[${formatTimestamp(seg.offset)}] ${seg.text}`)
    .join("\n");

  // Add chapter-by-chapter analysis context
  if (chapters.length > 0) {
    prompt += `
## CHAPTERS
${chapters.map((ch, i) => `${i + 1}. [${ch.formattedTime}] ${ch.title}`).join("\n")}

## TRANSCRIPT
${fullTranscript}
`;
  } else {
    prompt += `
## TRANSCRIPT
(Identify 5 main topics with timestamps)

${fullTranscript}
`;
  }

  prompt += `
## OUTPUT REQUIREMENTS
- TLDR: 2 sentences max, mention specific names
- Sections: Exactly 5 key topics, each with 2 bullet points
- Be CONCISE - shorter output = faster response`;

  return prompt;
}

/**
 * Format seconds to timestamp (MM:SS or HH:MM:SS)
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
 * Generate AI-powered video summary with structured output
 * @param outputLanguage - Optional language code for output (e.g., 'ko', 'ja', 'es'). Defaults to 'en'.
 */
export async function generateVideoSummary(
  transcript: TranscriptSegment[],
  chapters: Chapter[],
  videoTitle: string,
  videoDuration: number,
  aiConfig: AIConfig,
  outputLanguage?: string,
): Promise<VideoSummary> {
  const model = createAIModel(aiConfig);

  // Build video data object
  const videoData: VideoData = {
    title: videoTitle,
    channel: "", // Will be populated by caller if needed
    duration: formatTimestamp(videoDuration),
    durationSeconds: videoDuration,
  };

  // Construct rich context prompt
  const analysisPrompt = constructAnalysisPrompt(
    videoData,
    chapters,
    transcript,
  );

  // Build language-aware system prompt
  // Resolve language code to full language name and native script for clarity
  const langInfo = outputLanguage ? getLanguageByCode(outputLanguage) : null;
  const languageName = langInfo?.name || outputLanguage || "English";
  const nativeScript = langInfo?.native || languageName;

  const languageInstruction =
    outputLanguage && outputLanguage !== "en"
      ? `\n\n## OUTPUT LANGUAGE REQUIREMENT

**CRITICAL:** Write ALL output in **${languageName}** language.

LANGUAGE DETAILS:
- Target Language: ${languageName}
- Native Name: ${nativeScript}
- Script: Use ${nativeScript} script/characters for ALL text output
- ISO Code: ${outputLanguage} (for reference only, DO NOT use this in output)

INSTRUCTIONS:
1. Understand the transcript in its original language (may be any language)
2. Write the TLDR in ${languageName} using ${nativeScript} script
3. Write ALL section bullet points in ${languageName} using ${nativeScript} script
4. Keep entity names (people, companies, movies, products) in their ORIGINAL form - do NOT translate proper nouns
5. The summary should read naturally and fluently in ${languageName}

EXAMPLE for ${languageName}:
- If the target is Korean (한국어), write in Korean script: "영화 뉴스를 전합니다..."
- If the target is Japanese (日本語), write in Japanese: "映画ニュースをお届けします..."
- If the target is Burmese (မြန်မာဘာသာ), write in Myanmar script: "ရုပ်ရှင်သတင်းများ..."

DO NOT confuse with other languages. ${languageName} is NOT ${outputLanguage === "my" ? "Malay" : "another language"}.`
      : "";

  const systemPromptWithLanguage = SYSTEM_PROMPT + languageInstruction;

  console.log(
    `[AI] Generating summary with ${aiConfig.provider}${aiConfig.model ? ` (${aiConfig.model})` : ""}`,
  );
  console.log(
    `[AI] Context: ${analysisPrompt.length} chars, ${chapters.length > 0 ? chapters.length + " chapters" : "no chapters"}`,
  );
  console.log(`[AI] Transcript: ${transcript.length} segments`);
  if (outputLanguage && outputLanguage !== "en") {
    console.log(
      `[AI] Output language: ${languageName} (${nativeScript}) [${outputLanguage}]`,
    );
  }

  let object;
  try {
    console.log(
      `[AI] Calling generateObject with model: ${aiConfig.model || "default"}`,
    );
    const result = await generateObject({
      model,
      schema: VideoSummarySchema,
      schemaName: "VideoSummary",
      schemaDescription: "Concise video summary with short field names",
      system: systemPromptWithLanguage,
      prompt: analysisPrompt,

      // Output token limit for proper summaries
      // 2500 tokens = ~1800 words, enough for 5 detailed sections (150-250 chars each)
      maxOutputTokens: 2500,

      // Provider-specific options
      providerOptions:
        aiConfig.provider === "openai"
          ? {
              openai: {
                structuredOutputs: false, // Disable strict mode for flexibility
              },
            }
          : undefined,

      // temperature: 0 for deterministic, faster structured output
      temperature: 0,

      // Error handling
      maxRetries: 2,
      abortSignal: AbortSignal.timeout(60000), // 60s timeout for safety
    });
    object = result.object;
    console.log(`[AI] generateObject completed successfully`);
  } catch (genError: unknown) {
    const err = genError as Error & {
      cause?: unknown;
      text?: string;
      value?: unknown;
      response?: { text?: string };
    };
    console.error(`[AI] generateObject THREW ERROR:`, {
      name: err?.name,
      message: err?.message,
      cause: err?.cause,
      text: err?.text?.slice(0, 1000),
      value: err?.value,
      responseText: err?.response?.text?.slice(0, 1000),
      stack: err?.stack?.slice(0, 500),
    });
    throw genError; // Re-throw to be caught by caller
  }

  console.log(
    `[AI] Generated TLDR (${object.tldr.length} chars) and ${object.sections.length} sections`,
  );

  // Log quality metrics (using short field names: t=title, c=content)
  for (const section of object.sections) {
    console.log(`[AI]   - ${section.t}: ${section.c.length} chars`);
  }

  return object;
}

/**
 * Streaming version - yields partial results as AI generates them
 * TLDR appears in ~1-2s, sections stream progressively
 */
export async function* streamVideoSummary(
  transcript: TranscriptSegment[],
  chapters: Chapter[],
  videoTitle: string,
  videoDuration: number,
  aiConfig: AIConfig,
  outputLanguage?: string,
): AsyncGenerator<PartialVideoSummary, VideoSummary, unknown> {
  const model = createAIModel(aiConfig);

  const videoData: VideoData = {
    title: videoTitle,
    channel: "",
    duration: formatTimestamp(videoDuration),
    durationSeconds: videoDuration,
  };

  const analysisPrompt = constructAnalysisPrompt(
    videoData,
    chapters,
    transcript,
  );

  const langInfo = outputLanguage ? getLanguageByCode(outputLanguage) : null;
  const languageName = langInfo?.name || outputLanguage || "English";
  const nativeScript = langInfo?.native || languageName;

  const languageInstruction =
    outputLanguage && outputLanguage !== "en"
      ? `\n\n## OUTPUT LANGUAGE REQUIREMENT

**CRITICAL:** Write ALL output in **${languageName}** language.

LANGUAGE DETAILS:
- Target Language: ${languageName}
- Native Name: ${nativeScript}
- Script: Use ${nativeScript} script/characters for ALL text output
- ISO Code: ${outputLanguage} (for reference only, DO NOT use this in output)

INSTRUCTIONS:
1. Understand the transcript in its original language (may be any language)
2. Write the TLDR in ${languageName} using ${nativeScript} script
3. Write ALL section bullet points in ${languageName} using ${nativeScript} script
4. Keep entity names (people, companies, movies, products) in their ORIGINAL form - do NOT translate proper nouns
5. The summary should read naturally and fluently in ${languageName}

DO NOT confuse with other languages. ${languageName} is NOT ${outputLanguage === "my" ? "Malay" : "another language"}.`
      : "";

  const systemPromptWithLanguage = SYSTEM_PROMPT + languageInstruction;

  console.log(
    `[AI Stream] Starting streaming summary with ${aiConfig.provider}`,
  );

  const durationMinutes = videoDuration / 60;
  const requestId = generateRequestId(aiConfig.provider);
  const streamStart = Date.now();

  // Create heartbeat to detect stuck streams
  const heartbeat = createStreamHeartbeat(requestId);
  let firstChunkTime: number | null = null;
  let chunkCount = 0;

  const { partialObjectStream, object: finalObjectPromise } = streamObject({
    model,
    schema: VideoSummarySchema,
    schemaName: "VideoSummary",
    schemaDescription: "Concise 5-section video summary",
    system: systemPromptWithLanguage,
    prompt: analysisPrompt,
    maxOutputTokens: 2500,
    providerOptions: getProviderOptions(aiConfig.provider, aiConfig.model || "", durationMinutes),
    temperature: 0,
    maxRetries: 2,
    abortSignal: AbortSignal.timeout(60000),
  });

  // Yield partial results as they stream in
  let lastPartial: PartialVideoSummary = {};
  for await (const partial of partialObjectStream) {
    // Record first chunk timing
    if (firstChunkTime === null) {
      firstChunkTime = Date.now() - streamStart;
      console.log(`[AI:TIMING] First chunk received after ${firstChunkTime}ms`);
    }
    
    heartbeat.tick();
    chunkCount++;
    lastPartial = partial;
    yield partial;
  }

  // Stop heartbeat monitoring
  heartbeat.stop();

  // Log timing breakdown
  const totalStreamMs = Date.now() - streamStart;
  logTimingBreakdown({
    requestId,
    modelInitMs: 0, // Model init happens before this function
    firstChunkMs: firstChunkTime || totalStreamMs,
    totalMs: totalStreamMs,
    chunkCount,
  });

  // Try to get the final complete object, fall back to last partial if parse fails
  try {
    const finalObject = await finalObjectPromise;
    console.log(
      `[AI Stream] Complete: TLDR (${finalObject.tldr?.length || 0} chars), ${finalObject.sections?.length || 0} sections`,
    );
    return finalObject;
  } catch (error) {
    // Log partial snapshot before error
    logPartialSnapshot(requestId, lastPartial as { tldr?: string; sections?: unknown[] });
    
    // If final parse fails, construct from last partial
    console.warn(
      `[AI Stream] Final parse failed, using partial: ${error instanceof Error ? error.message : error}`,
    );

    // Return what we have from partial streaming
    const fallback: VideoSummary = {
      tldr: lastPartial.tldr || "Summary could not be fully generated.",
      sections: (lastPartial.sections as VideoSummary["sections"]) || [],
    };
    console.log(
      `[AI Stream] Fallback: TLDR (${fallback.tldr.length} chars), ${fallback.sections.length} sections`,
    );
    return fallback;
  }
}

/**
 * Stream TLDR character-by-character for instant feedback
 * Uses smoothStream for ChatGPT-like smooth text appearance
 */
export async function* streamTLDR(
  transcriptSample: string,
  videoTitle: string,
  aiConfig: AIConfig,
  outputLanguage?: string,
): AsyncGenerator<string, string, unknown> {
  const model = createAIModel(aiConfig);

  const langInfo = outputLanguage ? getLanguageByCode(outputLanguage) : null;
  const languageName = langInfo?.name || outputLanguage || "English";

  const languageInstruction =
    outputLanguage && outputLanguage !== "en"
      ? ` Respond in ${languageName}.`
      : "";

  console.log(`[AI TLDR] Starting streaming TLDR with ${aiConfig.provider}`);

  const { textStream } = streamText({
    model,
    prompt: `Write a 2-sentence TLDR summary for this YouTube video.${languageInstruction}

Video: "${videoTitle}"

Transcript excerpt:
${transcriptSample.slice(0, 4000)}

Requirements:
- Exactly 2 sentences (80-150 characters total)
- Mention specific names, topics, or key points
- Be concise and informative`,
    maxOutputTokens: 150,
    temperature: 0,
    experimental_transform: smoothStream({ delayInMs: 15 }),
  });

  let fullText = "";
  for await (const chunk of textStream) {
    fullText += chunk;
    yield chunk;
  }

  console.log(`[AI TLDR] Complete: ${fullText.length} chars`);
  return fullText;
}
