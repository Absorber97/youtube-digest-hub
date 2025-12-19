from http.server import BaseHTTPRequestHandler
import json
from urllib.parse import parse_qs, urlparse
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api.proxies import WebshareProxyConfig
import os


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        # Parse query params
        query = parse_qs(urlparse(self.path).query)
        video_id = query.get("videoId", [None])[0]

        if not video_id:
            self.send_response(400)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Missing videoId"}).encode())
            return

        # Use Webshare proxy
        proxy_username = os.environ.get("WEBSHARE_PROXY_USERNAME", "zhjwsdst")
        proxy_password = os.environ.get("WEBSHARE_PROXY_PASSWORD", "8ihpp19um391")

        ytt_api = YouTubeTranscriptApi(
            proxy_config=WebshareProxyConfig(
                proxy_username=proxy_username,
                proxy_password=proxy_password,
            )
        )

        try:
            # Fetch transcript
            transcript = ytt_api.fetch(video_id)
            segments = [
                {"text": s.text, "offset": s.start, "duration": s.duration}
                for s in transcript
            ]

            # Also get language info
            transcript_list = ytt_api.list(video_id)
            language_code = None
            language_name = None
            is_generated = False

            for t in transcript_list:
                if not t.is_generated:
                    language_code = t.language_code
                    language_name = t.language
                    break
            if not language_code:
                for t in transcript_list:
                    if t.is_generated:
                        language_code = t.language_code
                        language_name = t.language
                        is_generated = True
                        break

            self.send_response(200)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(
                json.dumps(
                    {
                        "segments": segments,
                        "language_code": language_code,
                        "language_name": language_name,
                        "is_generated": is_generated,
                    }
                ).encode()
            )
        except Exception as e:
            self.send_response(500)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode())
