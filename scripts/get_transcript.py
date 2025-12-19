#!/usr/bin/env python3
import sys
import json
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api.proxies import WebshareProxyConfig

video_id = sys.argv[1]
# Optional: pass "language_only" as second arg to only get language info
language_only = len(sys.argv) > 2 and sys.argv[2] == "language_only"

ytt_api = YouTubeTranscriptApi(
    proxy_config=WebshareProxyConfig(
        proxy_username="zhjwsdst",
        proxy_password="8ihpp19um391",
    )
)

try:
    # List available transcripts to detect original language
    transcript_list = ytt_api.list(video_id)
    
    # Try to find manually created transcript first (original language)
    # Fall back to auto-generated transcript
    transcript_info = None
    language_code = None
    language_name = None
    is_generated = False
    
    try:
        # Manually created transcripts are typically in the original language
        for t in transcript_list:
            if not t.is_generated:
                transcript_info = t
                break
        if not transcript_info:
            # Fall back to first generated transcript
            for t in transcript_list:
                if t.is_generated:
                    transcript_info = t
                    is_generated = True
                    break
    except:
        pass
    
    if transcript_info:
        language_code = transcript_info.language_code
        language_name = transcript_info.language
    
    # If only language detection requested, return early
    if language_only:
        print(json.dumps({
            "language_code": language_code,
            "language_name": language_name,
            "is_generated": is_generated
        }))
    else:
        # Fetch full transcript
        transcript = ytt_api.fetch(video_id)
        segments = [{"text": s.text, "offset": s.start, "duration": s.duration} for s in transcript]
        print(json.dumps({
            "segments": segments,
            "language_code": language_code,
            "language_name": language_name,
            "is_generated": is_generated
        }))
except Exception as e:
    print(json.dumps({"error": str(e)}))
