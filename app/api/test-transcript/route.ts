import { NextRequest, NextResponse } from 'next/server';
import { getVideoData } from '@/lib/youtube/fetcher';

export async function POST(request: NextRequest) {
  try {
    const { url } = await request.json();

    if (!url) {
      return NextResponse.json({ error: 'Missing url' }, { status: 400 });
    }

    console.log('[Test] Fetching video data for:', url);
    const videoData = await getVideoData(url);

    return NextResponse.json({
      success: true,
      video: {
        id: videoData.id,
        title: videoData.title,
        channel: videoData.channel,
        duration: videoData.duration,
        durationSeconds: videoData.durationSeconds,
        viewCount: videoData.viewCount,
        chaptersCount: videoData.chapters.length,
        chapters: videoData.chapters,
        transcriptCount: videoData.transcript.length,
        transcriptSample: videoData.transcript.slice(0, 3),
      },
    });
  } catch (error: unknown) {
    console.error('[Test] Error:', error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
