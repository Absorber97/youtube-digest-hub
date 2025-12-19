import { NextRequest, NextResponse } from "next/server";
import { Innertube, Platform } from "youtubei.js";
import { ProxyAgent } from "undici";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";
import { isTranscriptSupported } from "@/lib/languages";

const execAsync = promisify(exec);

/**
 * Create proxy agent for Webshare rotating residential proxy
 * Required for Vercel deployment since YouTube blocks cloud IPs
 *
 * Uses random session ID suffix to get fresh IP for each instance
 * Format: username-{sessionId}:password@p.webshare.io:80
 */
function createProxyAgent(): ProxyAgent | undefined {
  const username = process.env.WEBSHARE_PROXY_USERNAME;
  const password = process.env.WEBSHARE_PROXY_PASSWORD;

  if (!username || !password) {
    return undefined;
  }

  // Generate random session ID for IP rotation (1-99999)
  const sessionId = Math.floor(Math.random() * 99999) + 1;

  const proxyUrl = `http://${username}-${sessionId}:${password}@p.webshare.io:80`;
  console.log(`[Preview] Using Webshare proxy with session ${sessionId}`);
  return new ProxyAgent(proxyUrl);
}

const proxyAgent = createProxyAgent();

// Singleton Innertube instance with pre-warming
let innertube: Innertube | null = null;
let innertubePromise: Promise<Innertube> | null = null;

async function getInnertube(): Promise<Innertube> {
  if (innertube) return innertube;
  if (!innertubePromise) {
    innertubePromise = Innertube.create({
      // Use proxy if available (required for Vercel - YouTube blocks cloud IPs)
      fetch: proxyAgent
        ? (input, init) =>
            Platform.shim.fetch(input, {
              ...init,
              dispatcher: proxyAgent,
            } as RequestInit)
        : undefined,
    }).then((yt) => {
      innertube = yt;
      return yt;
    });
  }
  return innertubePromise;
}

// Pre-warm Innertube on module load
getInnertube().catch(() => {});

// Simple in-memory cache for preview data (5 minute TTL during development)
const previewCache = new Map<string, { data: PreviewData; expires: number }>();
const CACHE_TTL = process.env.NODE_ENV === 'development' ? 5 * 60 * 1000 : 60 * 60 * 1000; // 5 min dev, 1 hour prod

// Request deduplication: prevent duplicate in-flight requests for same video
const pendingRequests = new Map<string, Promise<PreviewData>>();

// Auto-cleanup for pending requests (5 min max)
const PENDING_REQUEST_TIMEOUT = 5 * 60 * 1000;

interface PreviewData {
  title: string;
  channel: string;
  thumbnail: string;
  duration: string | null;
  originalLanguage: string | null;
  originalLanguageName: string | null;
  transcriptSupported: boolean;
  isShort?: boolean; // YouTube Shorts detection
}

/**
 * Detect language from title using Unicode script detection
 * Fallback when transcript is not available
 */
function detectLanguageFromTitle(
  title: string,
): { code: string; name: string } | null {
  if (!title) return null;

  // Check for specific scripts in the title
  // Burmese/Myanmar: \u1000-\u109F
  if (/[\u1000-\u109F]/.test(title)) {
    console.log("[Language] Detected Burmese from title:", title.slice(0, 50));
    return { code: "my", name: "Burmese" };
  }
  // Korean: \uAC00-\uD7AF (Hangul syllables) or \u1100-\u11FF (Hangul Jamo)
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(title)) {
    console.log("[Language] Detected Korean from title:", title.slice(0, 50));
    return { code: "ko", name: "Korean" };
  }
  // Japanese: Hiragana \u3040-\u309F, Katakana \u30A0-\u30FF
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(title)) {
    console.log("[Language] Detected Japanese from title:", title.slice(0, 50));
    return { code: "ja", name: "Japanese" };
  }
  // Chinese: \u4E00-\u9FFF (CJK Unified Ideographs) - check after Japanese
  if (
    /[\u4E00-\u9FFF]/.test(title) &&
    !/[\u3040-\u309F\u30A0-\u30FF]/.test(title)
  ) {
    console.log("[Language] Detected Chinese from title:", title.slice(0, 50));
    return { code: "zh", name: "Chinese" };
  }
  // Thai: \u0E00-\u0E7F
  if (/[\u0E00-\u0E7F]/.test(title)) {
    console.log("[Language] Detected Thai from title:", title.slice(0, 50));
    return { code: "th", name: "Thai" };
  }
  // Arabic: \u0600-\u06FF
  if (/[\u0600-\u06FF]/.test(title)) {
    console.log("[Language] Detected Arabic from title:", title.slice(0, 50));
    return { code: "ar", name: "Arabic" };
  }
  // Hebrew: \u0590-\u05FF
  if (/[\u0590-\u05FF]/.test(title)) {
    console.log("[Language] Detected Hebrew from title:", title.slice(0, 50));
    return { code: "he", name: "Hebrew" };
  }
  // Hindi/Devanagari: \u0900-\u097F
  if (/[\u0900-\u097F]/.test(title)) {
    console.log("[Language] Detected Hindi from title:", title.slice(0, 50));
    return { code: "hi", name: "Hindi" };
  }
  // Tamil: \u0B80-\u0BFF
  if (/[\u0B80-\u0BFF]/.test(title)) {
    console.log("[Language] Detected Tamil from title:", title.slice(0, 50));
    return { code: "ta", name: "Tamil" };
  }
  // Russian/Cyrillic: \u0400-\u04FF
  if (/[\u0400-\u04FF]/.test(title)) {
    console.log("[Language] Detected Russian from title:", title.slice(0, 50));
    return { code: "ru", name: "Russian" };
  }
  // Greek: \u0370-\u03FF
  if (/[\u0370-\u03FF]/.test(title)) {
    console.log("[Language] Detected Greek from title:", title.slice(0, 50));
    return { code: "el", name: "Greek" };
  }
  // Vietnamese: check for specific diacritics
  if (
    /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(
      title,
    )
  ) {
    console.log("[Language] Detected Vietnamese from title:", title.slice(0, 50));
    return { code: "vi", name: "Vietnamese" };
  }

  // Latin-only titles: assume English (most common case)
  // Matches ASCII + Latin Extended (accented chars for Spanish, French, German, etc.)
  const isLatinOnly = /^[\x00-\x7F\u00C0-\u024F\s.,!?'"()\-–—:;#@&*%$0-9]+$/.test(title);
  if (isLatinOnly && title.trim().length > 0) {
    console.log("[Language] Latin-only title, defaulting to English:", title.slice(0, 50));
    return { code: "en", name: "English" };
  }

  console.log("[Language] Could not detect language from title:", title.slice(0, 50));
  return null;
}

/**
 * Detect original language from transcript using Python script or Innertube
 */
async function detectTranscriptLanguage(
  videoId: string,
): Promise<{ code: string; name: string } | null> {
  console.log(`[Language] Starting transcript detection for video: ${videoId}`);

  // Try Python script first (more reliable for language detection)
  try {
    const scriptPath = path.join(process.cwd(), "scripts", "get_transcript.py");
    console.log(`[Language] Running Python script: ${scriptPath}`);
    const { stdout, stderr } = await execAsync(
      `python3 "${scriptPath}" "${videoId}" language_only`,
      { timeout: 10000 },
    );
    
    if (stderr) {
      console.warn(`[Language] Python script stderr:`, stderr);
    }
    
    const result = JSON.parse(stdout);
    console.log(`[Language] Python script result:`, result);

    if (!result.error && result.language_code) {
      console.log(`[Language] Detected from transcript: ${result.language_code}`);
      return {
        code: result.language_code,
        name: result.language_name || result.language_code,
      };
    }
  } catch (error) {
    console.warn(`[Language] Python script failed:`, error instanceof Error ? error.message : error);
  }

  // Fallback: Try Innertube for transcript language
  try {
    console.log(`[Language] Trying Innertube fallback`);
    const yt = await getInnertube();
    const info = await yt.getInfo(videoId);
    const transcriptData = await info.getTranscript();

    // Try to get language from transcript metadata
    const transcriptInfo = transcriptData?.transcript;
    if (transcriptInfo) {
      // Check for language in the transcript content
      // Cast to Record to access dynamic properties not in type definitions
      const transcriptRecord = transcriptInfo as unknown as Record<string, unknown>;
      const selectedLang =
        (transcriptRecord.selected_language as string) ||
        (transcriptRecord.language_code as string) ||
        (transcriptRecord.languageCode as string);

      if (selectedLang) {
        console.log(`[Language] Innertube detected: ${selectedLang}`);
        return {
          code: selectedLang,
          name: selectedLang,
        };
      }
    }
    console.log(`[Language] Innertube: no language in transcript metadata`);
  } catch (error) {
    console.warn(`[Language] Innertube failed:`, error instanceof Error ? error.message : error);
  }

  console.log(`[Language] All transcript detection methods failed for ${videoId}`);
  return null;
}

/**
 * Extract video ID from YouTube URL
 */
function extractVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/,
    /youtube\.com\/embed\/([^&\n?#]+)/,
    /youtube\.com\/v\/([^&\n?#]+)/,
    /youtube\.com\/shorts\/([^&\n?#]+)/, // YouTube Shorts support
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }

  return null;
}

/**
 * Format seconds to human readable duration
 */
function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Fetch preview data with request deduplication
 * Prevents duplicate in-flight requests for the same video
 */
async function fetchPreviewWithDedup(
  videoId: string,
  url: string,
): Promise<PreviewData> {
  // Check if there's already a pending request for this video
  const existing = pendingRequests.get(videoId);
  if (existing) {
    return existing;
  }

  // Create the actual fetch promise
  const fetchPromise = (async (): Promise<PreviewData> => {
    try {
      console.log(`[Preview] Fetching preview for video: ${videoId}`);
      
      // PARALLEL: Fetch metadata and detect language simultaneously
      // Timeout increased to 12s to allow Python script (10s internal timeout) to complete
      const [infoResult, languageResult] = await Promise.all([
        getInnertube().then((yt) => yt.getBasicInfo(videoId)),
        Promise.race([
          detectTranscriptLanguage(videoId),
          new Promise<null>((resolve) => {
            setTimeout(() => {
              console.log(`[Language] Timeout reached (12s) for video: ${videoId}`);
              resolve(null);
            }, 12000);
          }),
        ]),
      ]);

      let durationSeconds = infoResult.basic_info.duration || 0;
      const title = infoResult.basic_info.title || "Unknown Title";
      
      // Log basic_info for debugging duration issues
      console.log(`[Preview] basic_info:`, {
        videoId,
        title: title?.slice(0, 40),
        durationRaw: infoResult.basic_info.duration,
        durationSeconds,
        author: infoResult.basic_info.author,
      });
      
      // Fallback: If no duration from getBasicInfo, try getInfo (more comprehensive but slower)
      if (durationSeconds === 0) {
        console.log(`[Preview] No duration from getBasicInfo, trying getInfo fallback...`);
        try {
          const yt = await getInnertube();
          const fullInfo = await yt.getInfo(videoId);
          durationSeconds = fullInfo.basic_info.duration || 0;
          console.log(`[Preview] getInfo fallback duration:`, durationSeconds);
        } catch (e) {
          console.warn(`[Preview] getInfo fallback failed:`, e instanceof Error ? e.message : e);
        }
      }
      
      console.log(`[Preview] Transcript language result:`, languageResult);
      const originalLanguage = languageResult || detectLanguageFromTitle(title);
      console.log(`[Preview] Final originalLanguage:`, originalLanguage);

      // Detect YouTube Shorts: /shorts/ URL or duration < 60 seconds
      const isShort = url.includes("/shorts/") || durationSeconds < 60;

      return {
        title,
        channel: infoResult.basic_info.author || "Unknown Channel",
        thumbnail: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`,
        duration: durationSeconds > 0 ? formatDuration(durationSeconds) : null,
        originalLanguage: originalLanguage?.code || null,
        originalLanguageName: originalLanguage?.name || null,
        transcriptSupported: isTranscriptSupported(
          originalLanguage?.code || null,
        ),
        isShort,
      };
    } catch (error) {
      // Fallback to oEmbed
      console.log(`[Preview] Innertube failed, falling back to oEmbed:`, error instanceof Error ? error.message : error);
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
      const response = await fetch(oembedUrl);

      if (!response.ok) {
        throw new Error("Video not found");
      }

      const json = await response.json();
      
      // Try to detect language from title even in oEmbed fallback
      const titleLanguage = detectLanguageFromTitle(json.title);
      console.log(`[Preview] oEmbed fallback - detected language from title:`, titleLanguage);
      
      // For oEmbed fallback, detect Shorts from URL only (no duration available)
      const isShortFromUrl = url.includes("/shorts/");

      return {
        title: json.title,
        channel: json.author_name,
        thumbnail: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`,
        duration: null,
        originalLanguage: titleLanguage?.code || null,
        originalLanguageName: titleLanguage?.name || null,
        transcriptSupported: titleLanguage?.code 
          ? isTranscriptSupported(titleLanguage.code)
          : true,
        isShort: isShortFromUrl,
      };
    }
  })();

  // Store the pending request
  pendingRequests.set(videoId, fetchPromise);

  // Auto-cleanup pending request after timeout
  setTimeout(() => {
    pendingRequests.delete(videoId);
  }, PENDING_REQUEST_TIMEOUT);

  try {
    const data = await fetchPromise;
    // Cache successful result
    console.log(`[Preview] Caching result for ${videoId}, originalLanguage: ${data.originalLanguage}`);
    previewCache.set(videoId, { data, expires: Date.now() + CACHE_TTL });
    return data;
  } finally {
    // Clean up pending request when done
    pendingRequests.delete(videoId);
  }
}

// Response headers for caching
const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
  "X-Content-Type-Options": "nosniff",
};

const ERROR_HEADERS = {
  "Cache-Control": "no-cache",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: NextRequest) {
  const requestId = crypto.randomUUID().slice(0, 8);
  const startTime = Date.now();
  const url = request.nextUrl.searchParams.get("url");

  console.log(`[Preview:${requestId}] Request received:`, {
    url: url?.slice(0, 60),
    timestamp: new Date().toISOString(),
  });

  if (!url) {
    console.log(`[Preview:${requestId}] ERROR: Missing url parameter`);
    return NextResponse.json(
      { error: "Missing url" },
      {
        status: 400,
        headers: ERROR_HEADERS,
      },
    );
  }

  const videoId = extractVideoId(url);

  if (!videoId) {
    console.log(`[Preview:${requestId}] ERROR: Invalid URL format`);
    return NextResponse.json(
      { error: "Invalid URL" },
      {
        status: 400,
        headers: ERROR_HEADERS,
      },
    );
  }

  // Check cache first (fastest path)
  const cached = previewCache.get(videoId);
  const cacheStatus = cached 
    ? (cached.expires > Date.now() ? "HIT" : "EXPIRED") 
    : "MISS";
  
  console.log(`[Preview:${requestId}] Cache check:`, {
    videoId,
    cacheStatus,
    cacheExpiry: cached ? new Date(cached.expires).toISOString() : null,
  });
  
  if (cached && cached.expires > Date.now()) {
    console.log(`[Preview:${requestId}] Response (cached):`, {
      duration: Date.now() - startTime,
      originalLanguage: cached.data.originalLanguage,
    });
    return NextResponse.json(cached.data, { headers: CACHE_HEADERS });
  }

  try {
    const data = await fetchPreviewWithDedup(videoId, url);
    console.log(`[Preview:${requestId}] Response (fresh):`, {
      videoId,
      duration: Date.now() - startTime,
      originalLanguage: data.originalLanguage,
      transcriptSupported: data.transcriptSupported,
    });
    return NextResponse.json(data, { headers: CACHE_HEADERS });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Fetch failed";
    const status = msg.includes("not found") ? 404 : 500;
    console.error(`[Preview:${requestId}] ERROR:`, {
      videoId,
      duration: Date.now() - startTime,
      error: msg,
      status,
    });
    return NextResponse.json(
      { error: msg },
      {
        status,
        headers: ERROR_HEADERS,
      },
    );
  }
}
