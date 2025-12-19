import { Innertube, Platform } from "youtubei.js";
import { ProxyAgent } from "undici";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";

const execAsync = promisify(exec);

/**
 * Create proxy agent for Webshare rotating residential proxy
 * Required for Vercel deployment since YouTube blocks cloud IPs
 *
 * Uses random session ID suffix to get fresh IP for each Innertube instance
 * Format: username-{sessionId}:password@p.webshare.io:80
 */
function createProxyAgent(): ProxyAgent | undefined {
  const username = process.env.WEBSHARE_PROXY_USERNAME;
  const password = process.env.WEBSHARE_PROXY_PASSWORD;

  if (!username || !password) {
    console.log("[Innertube] No proxy configured, using direct connection");
    return undefined;
  }

  // Generate random session ID for IP rotation (1-99999)
  const sessionId = Math.floor(Math.random() * 99999) + 1;

  // Webshare rotating residential proxy with session ID
  const proxyUrl = `http://${username}-${sessionId}:${password}@p.webshare.io:80`;
  console.log(`[Innertube] Using Webshare proxy with session ${sessionId}`);
  return new ProxyAgent(proxyUrl);
}

// Create proxy agent at module load (gets fresh IP on cold start)
const proxyAgent = createProxyAgent();

export interface TranscriptSegment {
  text: string;
  offset: number; // seconds
  duration: number;
}

export interface VideoMetadata {
  id: string;
  title: string;
  author_name: string; // channel name
  thumbnail_url: string;
  html: string; // embed code
}

export interface VideoData {
  id: string;
  title: string;
  channel: string;
  channelUrl?: string; // Channel URL for linking
  thumbnail: string;
  duration: string; // formatted: "12:34"
  durationSeconds: number;
  viewCount?: number;
  description?: string;
  uploadDate?: string; // Original YouTube upload date
  transcript: TranscriptSegment[];
  chapters: Chapter[];
  isShort?: boolean; // YouTube Shorts detection (< 60s or /shorts/ URL)
}

export interface Chapter {
  title: string;
  timestamp: number; // seconds
  formattedTime: string; // "5:30" or "1:05:30"
}

// Singleton Innertube instance with pre-warming
let innertubeInstance: Innertube | null = null;
let innertubePromise: Promise<Innertube> | null = null;

async function getInnertube(): Promise<Innertube> {
  if (innertubeInstance) return innertubeInstance;
  if (!innertubePromise) {
    innertubePromise = Innertube.create({
      // CRITICAL: Skip player JS parsing - saves 10-40s on serverless cold starts!
      // This works fine for metadata + transcripts, just not streaming URLs
      retrieve_player: false,
      // Generate session locally to avoid extra round-trip
      generate_session_locally: true,
      // Use proxy if available (required for Vercel - YouTube blocks cloud IPs)
      fetch: proxyAgent
        ? (input, init) =>
            Platform.shim.fetch(input, {
              ...init,
              dispatcher: proxyAgent,
            } as RequestInit)
        : undefined,
    }).then((yt) => {
      innertubeInstance = yt;
      return yt;
    });
  }
  return innertubePromise;
}

// Pre-warm Innertube on module load
getInnertube().catch(() => {});

// In-memory cache with TTL
const transcriptCache = new Map<
  string,
  { data: TranscriptSegment[]; expires: number }
>();
const videoDataCache = new Map<string, { data: VideoData; expires: number }>();
// Longer cache on Vercel (24h) vs local (1h) - serverless benefits from caching
const CACHE_TTL = process.env.VERCEL
  ? 24 * 60 * 60 * 1000 // 24 hours on Vercel
  : 60 * 60 * 1000; // 1 hour locally

/**
 * Check if running in local development environment
 * Used to optimize transcript fetching path
 */
function isLocalDevelopment(): boolean {
  return process.env.NODE_ENV === 'development' || !process.env.VERCEL;
}

/**
 * Wrap a promise with a timeout
 * Rejects with error if timeout expires before promise resolves
 */
function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error(`[${label}] Timeout after ${timeoutMs}ms`)),
        timeoutMs
      )
    ),
  ]);
}

/**
 * Extract video ID from any YouTube URL format
 */
export function extractVideoId(url: string): string | null {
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
 * Get metadata via oEmbed (no API key required!)
 */
export async function getMetadata(url: string): Promise<VideoMetadata> {
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
  const response = await fetch(oembedUrl);

  if (!response.ok) {
    throw new Error(`Failed to fetch metadata: ${response.statusText}`);
  }

  const data = await response.json();
  const videoId = extractVideoId(url);

  if (!videoId) {
    throw new Error("Invalid YouTube URL");
  }

  return {
    id: videoId,
    ...data,
  };
}

/**
 * Parse transcript segments from Innertube transcript data
 */
function parseTranscriptSegments(transcriptData: unknown): TranscriptSegment[] {
  const segments = (
    transcriptData as {
      transcript?: { content?: { body?: { initial_segments?: unknown[] } } };
    }
  )?.transcript?.content?.body?.initial_segments;

  if (!segments || segments.length === 0) {
    throw new Error("No transcript segments found");
  }

  const result: TranscriptSegment[] = [];

  for (const segment of segments) {
    const seg = segment as {
      snippet?: { text?: string };
      start_ms: string;
      end_ms?: string;
    };
    if (seg.snippet?.text) {
      const startMs = parseInt(seg.start_ms, 10);
      const endMs = seg.end_ms ? parseInt(seg.end_ms, 10) : startMs;
      result.push({
        text: seg.snippet.text,
        offset: Math.floor(startMs / 1000),
        duration: Math.floor((endMs - startMs) / 1000),
      });
    }
  }

  return result;
}

/**
 * Get transcript from an existing VideoInfo object (avoids duplicate getInfo call)
 */
async function getTranscriptFromInfo(
  info: Awaited<ReturnType<Innertube["getInfo"]>>,
): Promise<TranscriptSegment[]> {
  const transcriptData = await info.getTranscript();
  return parseTranscriptSegments(transcriptData);
}

/**
 * Get transcript via Python API endpoint (works on Vercel!)
 * Uses youtube-transcript-api library with Webshare proxy
 */
async function getTranscriptFromPythonAPI(
  videoId: string,
): Promise<TranscriptSegment[]> {
  console.log(`[PythonAPI] Fetching transcript for ${videoId}...`);
  const startTime = Date.now();

  // Use absolute URL for server-side
  // CRITICAL: Always use localhost in development to avoid calling production
  const isDev = isLocalDevelopment();
  const baseUrl = isDev
    ? "http://localhost:3000"
    : (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "http://localhost:3000";

  console.log(`[PythonAPI] NODE_ENV: ${process.env.NODE_ENV}`);
  console.log(`[PythonAPI] isLocalDevelopment: ${isDev}`);
  console.log(`[PythonAPI] Using baseUrl: ${baseUrl}`);

  const url = `${baseUrl}/api/yt-transcript?videoId=${videoId}`;
  console.log(`[PythonAPI] Full URL: ${url}`);

  try {
    // Include bypass token for Vercel deployment protection
    const bypassToken = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (bypassToken) {
      headers["x-vercel-protection-bypass"] = bypassToken;
      console.log(`[PythonAPI] Using bypass token`);
    }

    const response = await fetch(url, { headers });

    const elapsed = Date.now() - startTime;
    console.log(
      `[PythonAPI] Response status: ${response.status} in ${elapsed}ms`,
    );

    const text = await response.text();
    console.log(`[PythonAPI] Response body length: ${text.length} chars`);
    console.log(`[PythonAPI] Response preview: ${text.substring(0, 200)}`);

    let result;
    try {
      result = JSON.parse(text);
    } catch {
      console.error(`[PythonAPI] Failed to parse JSON response`);
      throw new Error(`Invalid JSON response: ${text.substring(0, 100)}`);
    }

    if (result.error) {
      console.error(`[PythonAPI] API returned error: ${result.error}`);
      throw new Error(result.error);
    }

    if (result.segments && result.segments.length > 0) {
      console.log(
        `[PythonAPI] SUCCESS: Got ${result.segments.length} segments`,
      );
      return result.segments.map(
        (s: { text: string; offset: number; duration: number }) => ({
          text: s.text,
          offset: Math.floor(s.offset),
          duration: Math.floor(s.duration),
        }),
      );
    }

    throw new Error("No transcript segments in response");
  } catch (error) {
    const elapsed = Date.now() - startTime;
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`[PythonAPI] FAILED after ${elapsed}ms: ${errorMsg}`);
    throw error;
  }
}

/**
 * Get transcript via Python script (local development fallback)
 */
async function getTranscriptFromPythonScript(
  videoId: string,
): Promise<TranscriptSegment[]> {
  const scriptPath = path.join(process.cwd(), "scripts", "get_transcript.py");
  const env = {
    ...process.env,
    WEBSHARE_PROXY_USERNAME: process.env.WEBSHARE_PROXY_USERNAME || "",
    WEBSHARE_PROXY_PASSWORD: process.env.WEBSHARE_PROXY_PASSWORD || "",
  };

  const { stdout } = await execAsync(`python3 "${scriptPath}" "${videoId}"`, {
    env,
  });
  const result = JSON.parse(stdout);

  if (result.error) {
    throw new Error(result.error);
  }

  if (result.segments && result.segments.length > 0) {
    return result.segments.map(
      (s: { text: string; offset: number; duration: number }) => ({
        text: s.text,
        offset: Math.floor(s.offset),
        duration: Math.floor(s.duration),
      }),
    );
  }

  throw new Error("No transcript segments found");
}

/**
 * Fetch URL using proxy if configured
 * Includes timeout and detailed logging for debugging
 */
async function fetchWithProxy(
  url: string,
  timeoutMs: number = 15000,
): Promise<string> {
  const urlPreview = url.length > 80 ? url.substring(0, 80) + "..." : url;
  const startTime = Date.now();
  console.log(`[fetchWithProxy] Starting: ${urlPreview}`);

  const username = process.env.WEBSHARE_PROXY_USERNAME;
  const password = process.env.WEBSHARE_PROXY_PASSWORD;

  if (username && password) {
    // Use undici fetch with proxy
    const { fetch: undiciFetch } = await import("undici");
    const sessionId = Math.floor(Math.random() * 99999) + 1;
    const proxyUrl = `http://${username}-${sessionId}:${password}@p.webshare.io:80`;
    const agent = new ProxyAgent(proxyUrl);
    console.log(`[fetchWithProxy] Using proxy session: ${sessionId}`);

    try {
      // Create abort controller for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        console.log(
          `[fetchWithProxy] Timeout after ${timeoutMs}ms, aborting...`,
        );
        controller.abort();
      }, timeoutMs);

      const response = await undiciFetch(url, {
        dispatcher: agent,
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });

      clearTimeout(timeoutId);
      console.log(`[fetchWithProxy] Response status: ${response.status}`);

      const text = await response.text();
      const elapsed = Date.now() - startTime;
      console.log(`[fetchWithProxy] Got ${text.length} chars in ${elapsed}ms`);

      return text;
    } catch (error) {
      const elapsed = Date.now() - startTime;
      const errorMsg = error instanceof Error ? error.message : String(error);
      const errorType = error?.constructor?.name || "Unknown";
      console.error(
        `[fetchWithProxy] Failed after ${elapsed}ms: ${errorType} - ${errorMsg}`,
      );
      throw error;
    }
  }

  // Direct fetch without proxy (with timeout)
  console.log(`[fetchWithProxy] No proxy configured, using direct fetch`);
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    const text = await response.text();
    const elapsed = Date.now() - startTime;
    console.log(
      `[fetchWithProxy] Got ${text.length} chars in ${elapsed}ms (direct)`,
    );

    return text;
  } catch (error) {
    const elapsed = Date.now() - startTime;
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(
      `[fetchWithProxy] Direct fetch failed after ${elapsed}ms: ${errorMsg}`,
    );
    throw error;
  }
}

/**
 * Extract caption URL from YouTube video page HTML
 */
function extractCaptionUrl(html: string): string | null {
  // Look for captionTracks in ytInitialPlayerResponse
  const captionMatch = html.match(/"captionTracks":\s*\[([^\]]+)\]/);
  if (!captionMatch) return null;

  // Extract first baseUrl
  const baseUrlMatch = captionMatch[1].match(/"baseUrl":\s*"([^"]+)"/);
  if (!baseUrlMatch) return null;

  // Decode Unicode escapes and URL encoding
  const url = baseUrlMatch[1].replace(/\\u0026/g, "&").replace(/\\\//g, "/");

  return url;
}

/**
 * Parse YouTube transcript XML to segments
 */
function parseTranscriptXml(xml: string): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];

  // Match <text start="X" dur="Y">content</text>
  const regex = /<text start="([^"]+)" dur="([^"]+)"[^>]*>([^<]*)<\/text>/g;
  let match;

  while ((match = regex.exec(xml)) !== null) {
    const start = parseFloat(match[1]);
    const duration = parseFloat(match[2]);
    // Decode HTML entities
    const text = match[3]
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\n/g, " ")
      .trim();

    if (text) {
      segments.push({
        text,
        offset: Math.floor(start),
        duration: Math.floor(duration),
      });
    }
  }

  return segments;
}

/**
 * Get transcript by directly fetching YouTube caption URL (TypeScript fallback)
 * Works when Innertube transcript fails but video has captions
 */
async function getTranscriptFromCaptionUrl(
  videoId: string,
): Promise<TranscriptSegment[]> {
  const totalStartTime = Date.now();
  console.log(`[CaptionURL] Starting caption URL fallback for ${videoId}`);

  try {
    // Step 1: Fetch video page HTML
    console.log(`[CaptionURL] Step 1: Fetching video page...`);
    const pageUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const html = await fetchWithProxy(pageUrl, 20000); // 20s timeout for page
    console.log(`[CaptionURL] Page HTML length: ${html.length} chars`);

    // Check if we got a valid YouTube page
    if (html.length < 10000) {
      console.error(
        `[CaptionURL] Page too short, might be blocked. Preview: ${html.substring(0, 500)}`,
      );
      throw new Error("YouTube page response too short - possibly blocked");
    }

    // Step 2: Extract caption URL
    console.log(`[CaptionURL] Step 2: Extracting caption URL...`);
    const captionUrl = extractCaptionUrl(html);
    if (!captionUrl) {
      // Log what we found in the page for debugging
      const hasCaptions = html.includes("captionTracks");
      const hasPlayerResponse = html.includes("ytInitialPlayerResponse");
      console.error(
        `[CaptionURL] No caption URL found. hasCaptions=${hasCaptions}, hasPlayerResponse=${hasPlayerResponse}`,
      );
      throw new Error("No caption tracks found in video page");
    }
    console.log(`[CaptionURL] Caption URL found (${captionUrl.length} chars)`);
    console.log(`[CaptionURL] Caption URL: ${captionUrl.substring(0, 150)}...`);
    console.log(
      `[CaptionURL] Has expire param: ${captionUrl.includes("expire=")}`,
    );
    console.log(
      `[CaptionURL] Has signature: ${captionUrl.includes("signature=") || captionUrl.includes("sig=")}`,
    );

    // Step 3: Fetch caption XML
    console.log(`[CaptionURL] Step 3: Fetching caption XML...`);
    const xml = await fetchWithProxy(captionUrl, 10000); // 10s timeout for XML
    console.log(`[CaptionURL] XML response length: ${xml.length} chars`);

    // Log content type detection
    const contentHint = xml.startsWith("<?xml")
      ? "XML declaration"
      : xml.startsWith("<transcript")
        ? "transcript element"
        : xml.startsWith("<text")
          ? "text element"
          : xml.startsWith("<!DOCTYPE")
            ? "HTML DOCTYPE"
            : xml.startsWith("<html")
              ? "HTML page"
              : xml.length === 0
                ? "EMPTY"
                : `Unknown (starts with: ${xml.substring(0, 50)})`;
    console.log(`[CaptionURL] Content type: ${contentHint}`);

    // Log first 500 chars for debugging
    console.log(`[CaptionURL] Raw response preview: ${xml.substring(0, 500)}`);

    // Check if we got valid XML
    if (!xml.includes("<text") && !xml.includes("<transcript")) {
      console.error(`[CaptionURL] Invalid XML - not a transcript response`);
      throw new Error("Caption response is not valid XML");
    }

    // Step 4: Parse XML to segments
    console.log(`[CaptionURL] Step 4: Parsing XML...`);
    const segments = parseTranscriptXml(xml);
    if (segments.length === 0) {
      console.error(
        `[CaptionURL] No segments parsed. XML preview: ${xml.substring(0, 500)}`,
      );
      throw new Error("No transcript segments parsed from XML");
    }

    const totalElapsed = Date.now() - totalStartTime;
    console.log(
      `[CaptionURL] SUCCESS: ${segments.length} segments in ${totalElapsed}ms`,
    );
    return segments;
  } catch (error) {
    const totalElapsed = Date.now() - totalStartTime;
    const errorMsg = error instanceof Error ? error.message : String(error);
    const errorType = error?.constructor?.name || "Unknown";
    console.error(
      `[CaptionURL] FAILED after ${totalElapsed}ms: ${errorType} - ${errorMsg}`,
    );
    throw error;
  }
}

/**
 * Get transcript using Python fallback only (for standalone use)
 * Main flow uses getTranscriptFromInfo() to avoid duplicate API calls
 */
export async function getTranscript(
  videoId: string,
): Promise<TranscriptSegment[]> {
  // Check cache first
  const cached = transcriptCache.get(videoId);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  // Use Python API fallback (Innertube path is handled in getVideoData)
  try {
    const transcript = await getTranscriptFromPythonAPI(videoId);
    if (transcript && transcript.length > 0) {
      transcriptCache.set(videoId, {
        data: transcript,
        expires: Date.now() + CACHE_TTL,
      });
      return transcript;
    }
  } catch (pythonError) {
    const message =
      pythonError instanceof Error ? pythonError.message : "Unknown error";
    if (
      message.includes("not have captions") ||
      message.includes("transcript")
    ) {
      throw new Error("No transcript available for this video");
    }
    throw new Error(`Failed to fetch transcript: ${message}`);
  }

  throw new Error("No transcript available for this video");
}

/**
 * Format seconds to MM:SS or HH:MM:SS
 */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Parse timestamp string (0:00, 00:00, or 0:00:00) to seconds
 */
function parseTimestamp(timestamp: string): number {
  const parts = timestamp.split(":").map((p) => parseInt(p, 10));
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

/**
 * Extract chapters from video description
 * Looks for patterns like "0:00 Introduction" or "5:30 - Main Topic"
 */
export function extractChapters(description: string): Chapter[] {
  if (!description) return [];

  const chapters: Chapter[] = [];
  // Match timestamps at start of line or after newline
  // Formats: 0:00, 00:00, 0:00:00, 00:00:00
  // Followed by optional separator (-, –, —, :, space) and title
  const regex =
    /(?:^|\n)\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—:\s]?\s*(.+?)(?=\n|$)/g;

  let match;
  while ((match = regex.exec(description)) !== null) {
    const timestamp = match[1];
    const title = match[2].trim();

    // Skip if title is empty or too short
    if (title.length < 2) continue;

    const seconds = parseTimestamp(timestamp);
    chapters.push({
      title,
      timestamp: seconds,
      formattedTime: timestamp,
    });
  }

  // Sort by timestamp to ensure correct order
  chapters.sort((a, b) => a.timestamp - b.timestamp);

  return chapters;
}

/**
 * Main function: get complete video data using youtubei.js
 * OPTIMIZED: Single getInfo() call for both metadata and transcript
 */
export async function getVideoData(url: string): Promise<VideoData> {
  const videoId = extractVideoId(url);
  if (!videoId) {
    throw new Error("Invalid YouTube URL");
  }

  // Check cache first
  const cached = videoDataCache.get(videoId);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  // OPTIMIZED: Fetch metadata and transcript in PARALLEL
  // - Use getBasicInfo() instead of getInfo() for faster metadata
  // - Go straight to Python API for transcript (Innertube is blocked since Dec 2025)
  const youtube = await getInnertube();

  // Start both requests in parallel
  const metadataPromise = youtube.getBasicInfo(videoId);
  const transcriptPromise = getTranscriptOptimized(videoId);

  // Wait for both to complete
  const [info, transcript] = await Promise.all([
    metadataPromise,
    transcriptPromise,
  ]);

  // Get video metadata from basic_info
  const durationSeconds = info.basic_info.duration || 0;
  const viewCount = info.basic_info.view_count;
  const description = info.basic_info.short_description || "";

  // Extract upload date - getBasicInfo() may have limited date info
  let uploadDate: string | undefined;
  try {
    const basicInfo = info.basic_info as { upload_date?: string };
    if (basicInfo.upload_date) {
      uploadDate = basicInfo.upload_date;
    }
    if (uploadDate) {
      console.log(`[VideoData] Upload date: ${uploadDate}`);
    }
  } catch {
    console.log("[VideoData] Could not extract upload date");
  }

  // Extract chapters from description
  const chapters = extractChapters(description);

  // Get highest quality thumbnail
  const thumbnails = info.basic_info.thumbnail || [];
  const thumbnail =
    thumbnails.length > 0
      ? thumbnails[thumbnails.length - 1].url
      : `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;

  // Get channel URL
  const channelId = info.basic_info.channel_id;
  const channelUrl = channelId
    ? `https://www.youtube.com/channel/${channelId}`
    : undefined;

  // Detect YouTube Shorts: /shorts/ URL or duration < 60 seconds
  const isShort = url.includes("/shorts/") || durationSeconds < 60;

  const data: VideoData = {
    id: videoId,
    title: info.basic_info.title || "Untitled",
    channel: info.basic_info.author || "Unknown",
    channelUrl,
    thumbnail,
    duration: formatDuration(durationSeconds),
    durationSeconds,
    viewCount,
    description,
    uploadDate,
    transcript,
    chapters,
    isShort,
  };

  // Cache the result
  videoDataCache.set(videoId, { data, expires: Date.now() + CACHE_TTL });

  return data;
}

/**
 * OPTIMIZED transcript fetching with environment-aware strategy
 * - LOCAL: Use Python script directly (fastest, no network hop)
 * - VERCEL: Race Caption URL vs Python API (first success wins)
 */
async function getTranscriptOptimized(
  videoId: string,
): Promise<TranscriptSegment[]> {
  // Check transcript cache first
  const cached = transcriptCache.get(videoId);
  if (cached && cached.expires > Date.now()) {
    console.log(
      `[Transcript] Using cached transcript (${cached.data.length} segments)`,
    );
    return cached.data;
  }

  const isDev = isLocalDevelopment();
  console.log(`[Transcript] Environment: ${isDev ? 'LOCAL' : 'VERCEL'}`);

  let transcript: TranscriptSegment[] = [];

  // LOCAL DEVELOPMENT: Use Python script directly (fastest path, no network)
  if (isDev) {
    console.log(`[Transcript] LOCAL: Using Python script directly...`);
    try {
      transcript = await withTimeout(
        getTranscriptFromPythonScript(videoId),
        30000, // 30s timeout for local script
        'python-script'
      );
      console.log(`[Transcript] LOCAL: Got ${transcript.length} segments from Python script`);
      transcriptCache.set(videoId, {
        data: transcript,
        expires: Date.now() + CACHE_TTL,
      });
      return transcript;
    } catch (scriptError) {
      const msg = scriptError instanceof Error ? scriptError.message : String(scriptError);
      console.log(`[Transcript] LOCAL: Python script failed: ${msg}`);
      
      // Fallback to Python API (localhost)
      try {
        console.log(`[Transcript] LOCAL: Falling back to Python API...`);
        transcript = await withTimeout(
          getTranscriptFromPythonAPI(videoId),
          20000,
          'python-api-local'
        );
        console.log(`[Transcript] LOCAL: Got ${transcript.length} segments from Python API`);
        transcriptCache.set(videoId, {
          data: transcript,
          expires: Date.now() + CACHE_TTL,
        });
        return transcript;
      } catch (apiError) {
        const apiMsg = apiError instanceof Error ? apiError.message : String(apiError);
        console.log(`[Transcript] LOCAL: Python API also failed: ${apiMsg}`);
      }
    }
  } else {
    // VERCEL: Race Caption URL vs Python API - first success wins
    console.log(`[Transcript] VERCEL: Racing Caption URL vs Python API...`);
    
    try {
      // Use Promise.any to race multiple methods
      transcript = await Promise.any([
        withTimeout(getTranscriptFromCaptionUrl(videoId), 15000, 'caption-url')
          .then(result => {
            console.log(`[Transcript] VERCEL: Caption URL won with ${result.length} segments`);
            return result;
          }),
        withTimeout(getTranscriptFromPythonAPI(videoId), 25000, 'python-api')
          .then(result => {
            console.log(`[Transcript] VERCEL: Python API won with ${result.length} segments`);
            return result;
          }),
      ]);
      
      console.log(`[Transcript] VERCEL: Got ${transcript.length} segments`);
      transcriptCache.set(videoId, {
        data: transcript,
        expires: Date.now() + CACHE_TTL,
      });
      return transcript;
    } catch (raceError) {
      // All methods failed
      const msg = raceError instanceof Error ? raceError.message : String(raceError);
      console.log(`[Transcript] VERCEL: All racing methods failed: ${msg}`);
    }
  }

  console.warn(`[Transcript] ALL METHODS FAILED for video ${videoId}`);
  return [];
}
