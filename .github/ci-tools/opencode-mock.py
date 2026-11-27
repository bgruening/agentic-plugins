#!/usr/bin/env python3
"""Minimal OpenAI-compatible mock server for headless OpenCode CI runs.

OpenCode streams chat completions; this serves one static SSE response so
`opencode run --model mock/mock "hi"` completes without any real provider.
Usage: opencode-mock.py [port]  (default 8931)
"""
import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8931
CHUNK = json.dumps({
    "id": "1", "object": "chat.completion", "created": 0, "model": "mock",
    "choices": [{"index": 0, "delta": {"role": "assistant", "content": "OK"}, "finish_reason": None}],
})
STOP = json.dumps({
    "id": "1", "object": "chat.completion", "created": 0, "model": "mock",
    "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}],
})


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("content-length", 0))
        self.rfile.read(n)
        self.send_response(200)
        self.send_header("content-type", "text/event-stream")
        self.end_headers()
        for part in (CHUNK, STOP):
            self.wfile.write(f"data: {part}\n\n".encode())
            self.wfile.flush()
        self.wfile.write(b"data: [DONE]\n\n")

    def log_message(self, *args):
        pass


HTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
