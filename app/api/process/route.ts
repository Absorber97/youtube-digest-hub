import { NextRequest, NextResponse } from "next/server";
import {
  getVideoData,
  getMetadata,
  extractVideoId,
} from "@/lib/youtube/fetcher";
import {
  formatVideoNote,
  formatMetadataOnlyNote,
  type AISummarySection,
} from "@/lib/craft/formatter";
import { sendToCraft } from "@/lib/craft/api-client";
import { generateVideoSummary } from "@/lib/ai/summarizer";
import { translateTranscript } from "@/lib/ai/translator";
import type { AIProvider } from "@/lib/ai/provider";
import { getEnvVarName } from "@/lib/ai/provider";
import { isTranscriptSupported, getLanguageByCode } from "@/lib/languages";

const CRAFT_API_ENDPOINT = "https://connect.craft.do/links/FVBsVrDjAKW/api/v1";

// Concise error messages - no sensitive info leakage
const ERROR_MESSAGES = {
  MISSING_FIELDS: "Missing youtubeUrl or craftApiKey",
  INVALID_API_KEY: (provider: string) => `Invalid ${provider} API key`,
  MISSING_API_KEY: (provider: string, env: string) =>
    `No ${provider} key. Provide in UI or set ${env}`,
  AI_FAILED: "AI generation failed. Check API key or try another provider.",
} as const;

export async function POST(request: NextRequest) {
  try {
    const {
      youtubeUrl,
      craftApiKey,
      aiProvider,
      aiApiKey,
      aiModel,
      outputLanguage,
      metadataOnly,
    } = await request.json();

    if (!youtubeUrl || !craftApiKey) {
      return NextResponse.json(
        { error: ERROR_MESSAGES.MISSING_FIELDS },
        { status: 400 },
      );
    }

    // Start timing
    const startTime = Date.now();
    const timing: Record<string, number> = {};

    // Handle metadata-only mode (for unsupported transcript languages)
    if (metadataOnly) {
      console.log("[Process] Metadata-only mode - skipping transcript/AI...");
      const fetchStart = Date.now();
      const metadata = await getMetadata(youtubeUrl);
      const videoId = extractVideoId(youtubeUrl);
      timing.fetch = Date.now() - fetchStart;

      // Get language info from outputLanguage (detected language passed from UI)
      const langInfo = outputLanguage
        ? getLanguageByCode(outputLanguage)
        : null;

      // Format metadata-only note
      const blocks = formatMetadataOnlyNote({
        id: videoId || metadata.id,
        title: metadata.title,
        channel: metadata.author_name,
        duration: undefined, // Not available from oEmbed
        originalLanguage: outputLanguage || undefined,
        originalLanguageName: langInfo?.name || undefined,
      });

      // Send to Craft
      console.log("[Process] Sending metadata-only note to Craft...");
      const craftStart = Date.now();
      const craftResult = await sendToCraft(
        blocks,
        {
          apiKey: craftApiKey,
          apiEndpoint: CRAFT_API_ENDPOINT,
        },
        metadata.title,
      );
      timing.craft = Date.now() - craftStart;

      if (!craftResult.success) {
        throw new Error(craftResult.error || "Failed to create Craft note");
      }

      const totalTime = Date.now() - startTime;
      console.log(`[Process] Metadata-only note created in ${totalTime}ms`);

      // Reduced payload - only essential data
      return NextResponse.json({
        ok: true,
        mode: "metadata",
        v: { t: metadata.title, ch: metadata.author_name },
        blocks: blocks.length,
        ms: timing,
      });
    }

    // 1. Fetch YouTube data (full mode with transcript)
    console.log("[Process] Fetching video data...");
    const fetchStart = Date.now();
    const videoData = await getVideoData(youtubeUrl);
    timing.fetch = Date.now() - fetchStart;
    console.log(`[Process] Got video: ${videoData.title}`);
    console.log(
      `[Process] Channel: ${videoData.channel}${videoData.channelUrl ? ` (${videoData.channelUrl})` : ""}`,
    );
    console.log(`[Process] Chapters: ${videoData.chapters.length}`);
    console.log(
      `[Process] Transcript segments: ${videoData.transcript.length}`,
    );

    // 2. Generate TLDR and AI Summary
    let tldr: string | undefined;
    let aiSummary: AISummarySection[] | undefined;
    let translatedTranscript: string | null = null;

    if (aiProvider) {
      // Provider selected - use AI-powered summary generation
      // API key can be from UI or environment variable (handled by createAIModel)
      try {
        const aiConfig = {
          provider: aiProvider as AIProvider,
          apiKey: aiApiKey || "", // Empty string if not provided - provider will check env var
          model: aiModel,
        };

        // Step 1: Translate transcript if non-English output language selected
        const needsTranslation = outputLanguage && outputLanguage !== "en";
        if (needsTranslation) {
          console.log(
            `[Process] Step 1: Translating transcript to ${outputLanguage}...`,
          );
          const translateStart = Date.now();
          const translationResult = await translateTranscript(
            videoData.transcript,
            outputLanguage,
            aiConfig,
          );
          timing.translation = Date.now() - translateStart;

          if (translationResult.text) {
            translatedTranscript = translationResult.text;
            console.log(
              `[Process] Translation complete: ${translatedTranscript.length} chars in ${(timing.translation / 1000).toFixed(1)}s`,
            );
          } else {
            console.warn(
              `[Process] Translation failed after ${(timing.translation / 1000).toFixed(1)}s - translated transcript card will not be shown`,
            );
            // translatedTranscript stays null - no translated card will be created
          }
        }

        // Step 2 & 3: Generate AI summary + TLDR
        console.log(
          `[Process] Step 2: Generating AI summary with ${aiProvider}${aiModel ? ` (${aiModel})` : ""}...`,
        );

        const summaryStart = Date.now();
        const result = await generateVideoSummary(
          videoData.transcript,
          videoData.chapters,
          videoData.title,
          videoData.durationSeconds,
          aiConfig,
          outputLanguage, // Pass output language to summarizer
        );
        timing.summary = Date.now() - summaryStart;

        tldr = result.tldr;
        // Map short field names (t, ts, sec, c) to full names for formatter
        aiSummary = result.sections.map((s) => ({
          title: s.t,
          content: s.c,
          timestamp: s.ts,
          timestampSeconds: s.sec,
        }));
        console.log(
          `[Process] AI generated TLDR (${tldr.length} chars) and ${aiSummary.length} sections in ${(timing.summary / 1000).toFixed(1)}s`,
        );
      } catch (aiError: unknown) {
        const errorMessage =
          aiError instanceof Error ? aiError.message : String(aiError);
        console.error("[Process] AI failed:", errorMessage.slice(0, 200));

        const isMissingKeyError = errorMessage.includes("No API key");
        return NextResponse.json(
          {
            error: isMissingKeyError
              ? ERROR_MESSAGES.MISSING_API_KEY(
                  aiProvider.toUpperCase(),
                  getEnvVarName(aiProvider as AIProvider),
                )
              : ERROR_MESSAGES.AI_FAILED,
          },
          { status: 400 },
        );
      }
    }
    // If no provider selected, continue without AI sections (tldr and aiSummary remain undefined)

    // 3. Format as beautiful Craft blocks with exact template structure
    console.log("[Process] Formatting Craft blocks...");
    const blocks = formatVideoNote(videoData, {
      tldr,
      aiSummary,
      groupByMinutes: 5,
      includeFullTranscript: true,
      outputLanguage: outputLanguage || "en",
      translatedTranscript,
    });

    // Log block structure for debugging
    const mainCard = blocks[0];
    console.log(
      `[Process] Created main card with ${mainCard.content?.length || 0} nested blocks`,
    );

    // 4. Send to Craft
    console.log("[Process] Sending to Craft...");
    const craftStart = Date.now();
    const result = await sendToCraft(
      blocks,
      {
        apiKey: craftApiKey,
        apiEndpoint: CRAFT_API_ENDPOINT,
      },
      videoData.title,
    );
    timing.craft = Date.now() - craftStart;

    if (!result.success) {
      throw new Error(result.error || "Failed to create Craft note");
    }

    // Calculate total time
    timing.total = Date.now() - startTime;
    console.log(
      `[Process] Success! Total time: ${(timing.total / 1000).toFixed(1)}s (fetch: ${(timing.fetch / 1000).toFixed(1)}s${timing.translation ? `, translate: ${(timing.translation / 1000).toFixed(1)}s` : ""}${timing.summary ? `, summary: ${(timing.summary / 1000).toFixed(1)}s` : ""}, craft: ${(timing.craft / 1000).toFixed(1)}s)`,
    );

    // Reduced payload - only essential data, short keys
    return NextResponse.json({
      ok: true,
      v: {
        id: videoData.id,
        t: videoData.title,
        ch: videoData.channel,
        dur: videoData.duration,
      },
      ai: aiProvider
        ? {
            p: aiProvider,
            m: aiModel || "default",
            sec: aiSummary?.length || 0,
          }
        : null,
      blocks: result.blockIds?.length || 0,
    });
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : "Unexpected error";
    console.error("[Process] Error:", errorMessage.slice(0, 200));
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
