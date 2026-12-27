"""Serve dist/ the way Cloudflare Pages will: static files plus the headers from dist/_headers.

  python3 tests/serve_dist.py [port]      (default 4173)

Lets the flow test run against the production build with the real security headers.
"""
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dist")
ROOT = os.path.normpath(ROOT)
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4173

RULES: list[tuple[str, dict[str, str]]] = []


def load_headers():
    path = os.path.join(ROOT, "_headers")
    if not os.path.exists(path):
        return
    current = None
    for raw in open(path, encoding="utf-8"):
        line = raw.split("#", 1)[0].rstrip()
        if not line.strip():
            continue
        if not line[0].isspace():
            current = {line.strip(): {}}
            RULES.append((line.strip(), current[line.strip()]))
        elif current is not None:
            k, v = line.strip().split(":", 1)
            list(current.values())[0][k.strip()] = v.strip()


TYPES = {".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json"}


def match(pattern: str, path: str) -> bool:
    if pattern == "/*":
        return True
    if pattern.endswith("/*"):
        return path.startswith(pattern[:-1])
    return path == pattern or (path == "/" and pattern == "/index.html")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass

    def end_headers(self):
        path = self.path.split("?", 1)[0]
        path = path if path != "/" else "/"
        headers: dict[str, str] = {}
        for pattern, h in RULES:
            if match(pattern, path):
                headers.update(h)
        for k, v in headers.items():
            self.send_header(k, v)
        super().end_headers()

    def guess_type(self, path):
        ext = os.path.splitext(path)[1].lower()
        return TYPES.get(ext) or super().guess_type(path)


if __name__ == "__main__":
    load_headers()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"serving {ROOT} on http://127.0.0.1:{PORT} with {len(RULES)} header rules", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
