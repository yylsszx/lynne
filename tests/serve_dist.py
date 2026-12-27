"""Serve dist/ the way Cloudflare Pages will: static files + _headers, plus the bare v3 proxy
endpoint that `functions/bare/v3/[[path]].js` implements in production.

  python3 tests/serve_dist.py [port]      (default 4173)

This lets the whole stack (Lynne + Ultraviolet service worker + bare transport + proxy) run
locally under http://127.0.0.1:4173, which Chromium treats as a secure context.
"""
import http.client
import json
import os
import sys
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dist")
ROOT = os.path.normpath(ROOT)
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4173

RULES: list[tuple[str, dict[str, str]]] = []

MAX_HEADER_VALUE = 3072
HEADER_MULTIPLE = {"set-cookie", "www-authenticate", "proxy-authenticate", "retry-after"}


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
            current = {}
            RULES.append((line.strip(), current))
        elif current is not None:
            k, v = line.strip().split(":", 1)
            current[k.strip()] = v.strip()


def match(pattern: str, path: str) -> bool:
    if pattern == "/*":
        return True
    if pattern.endswith("/*"):
        return path.startswith(pattern[:-1])
    return path == pattern or (path == "/" and pattern == "/index.html")


TYPES = {
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".txt": "text/plain; charset=utf-8",
    ".webmanifest": "application/manifest+json",
}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(NoRedirect)


def read_body(handler: BaseHTTPRequestHandler) -> bytes:
    te = (handler.headers.get("Transfer-Encoding") or "").lower()
    if "chunked" in te:
        chunks = []
        while True:
            size_line = handler.rfile.readline().strip()
            size = int(size_line.split(b";")[0] or b"0", 16)
            if size == 0:
                handler.rfile.readline()
                break
            chunks.append(handler.rfile.read(size))
            handler.rfile.readline()
        return b"".join(chunks)
    length = int(handler.headers.get("Content-Length") or 0)
    return handler.rfile.read(length) if length else b""


def bare_headers_json(response) -> str:
    """目标响应头 → x-bare-headers 的 JSON（set-cookie 用数组）"""
    out: dict[str, object] = {}
    for name, value in response.getheaders():
        lname = name.lower()
        if lname.startswith(":"):  # http2 伪头
            continue
        if lname in out:
            if isinstance(out[lname], list):
                out[lname].append(value)
            elif lname in HEADER_MULTIPLE:
                out[lname] = [out[lname], value]
            else:
                out[lname] += ", " + value
        else:
            out[lname] = [value] if lname in HEADER_MULTIPLE else value
    return json.dumps(out)


def handle_bare(handler: BaseHTTPRequestHandler) -> bool:
    path = handler.path.split("?", 1)[0]
    if not path.startswith("/bare/v3/"):
        return False
    request_headers = handler.headers

    target = request_headers.get("x-bare-url")
    if not target:
        handler.send_response(400)
        handler.send_header("Content-Type", "application/json")
        body = b'{"code":"MISSING_BARE_URL","id":"request.headers.x-bare-url","message":"Header was requested."}'
        handler.send_header("Content-Length", str(len(body)))
        handler.end_headers()
        handler.wfile.write(body)
        return True

    headers_json = request_headers.get("x-bare-headers")
    if not headers_json:
        parts: dict[int, str] = {}
        for name, value in request_headers.items():
            if name.lower().startswith("x-bare-headers-"):
                if not value.startswith(";"):
                    handler.send_response(400)
                    handler.send_header("Content-Type", "application/json")
                    body = b'{"code":"INVALID_BARE_HEADER","id":"request.headers.x-bare-headers","message":"Value didn\'t begin with semi-colon."}'
                    handler.send_header("Content-Length", str(len(body)))
                    handler.end_headers()
                    handler.wfile.write(body)
                    return True
                parts[int(name.lower().split("-")[-1])] = value[1:]
        if parts:
            headers_json = "".join(parts[i] for i in sorted(parts))

    try:
        outgoing = json.loads(headers_json or "{}")
    except json.JSONDecodeError:
        handler.send_response(400)
        handler.send_header("Content-Type", "application/json")
        body = b'{"code":"INVALID_BARE_HEADER","id":"request.headers.x-bare-headers","message":"Failed to parse."}'
        handler.send_header("Content-Length", str(len(body)))
        handler.end_headers()
        handler.wfile.write(body)
        return True

    body = read_body(handler) if handler.command not in ("GET", "HEAD") else None
    req = urllib.request.Request(target, data=body, method=handler.command)
    for name, value in outgoing.items():
        if value is None:
            continue
        for v in value if isinstance(value, list) else [value]:
            req.add_header(name, str(v))

    try:
        upstream = OPENER.open(req, timeout=60)
    except urllib.error.HTTPError as err:
        upstream = err
    except Exception:
        handler.send_response(500)
        handler.send_header("Content-Type", "application/json")
        body = b'{"code":"ERROR_CONNECTING","id":"fetch","message":"Unable to connect to the remote server."}'
        handler.send_header("Content-Length", str(len(body)))
        handler.end_headers()
        handler.wfile.write(body)
        return True

    payload = upstream.read() if handler.command != "HEAD" else b""
    xh = bare_headers_json(upstream)

    handler.send_response(200)
    if len(xh) > MAX_HEADER_VALUE:
        for i in range(0, len(xh), MAX_HEADER_VALUE):
            handler.send_header("x-bare-headers-%d" % (i // MAX_HEADER_VALUE), ";" + xh[i : i + MAX_HEADER_VALUE])
    else:
        handler.send_header("x-bare-headers", xh)
    handler.send_header("x-bare-status", str(upstream.status if hasattr(upstream, "status") else upstream.code))
    try:
        status, reason = upstream.status, upstream.reason
    except AttributeError:
        status, reason = upstream.code, upstream.msg or ""
    if reason:
        handler.send_header("x-bare-status-text", reason)
    handler.send_header("Content-Length", str(len(payload)))
    handler.end_headers()
    if payload:
        handler.wfile.write(payload)
    return True


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        self.route()

    def do_HEAD(self):
        self.route()

    def do_POST(self):
        self.route()

    def do_PUT(self):
        self.route()

    def do_DELETE(self):
        self.route()

    def do_OPTIONS(self):
        self.route()

    def do_PATCH(self):
        self.route()

    def route(self):
        if handle_bare(self):
            return
        path = self.path.split("?", 1)[0]
        fs_path = os.path.normpath(os.path.join(ROOT, path.lstrip("/")))
        if not fs_path.startswith(ROOT):
            self.send_response(403)
            self.end_headers()
            return
        if os.path.isdir(fs_path):
            fs_path = os.path.join(fs_path, "index.html")
        if not os.path.isfile(fs_path):
            fs_path = os.path.join(ROOT, "index.html")  # SPA fallback
        if not os.path.isfile(fs_path):
            self.send_response(404)
            self.end_headers()
            return
        body = open(fs_path, "rb").read()
        ext = os.path.splitext(fs_path)[1].lower()
        self.send_response(200)
        self.send_header("Content-Type", TYPES.get(ext) or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        for pattern, headers in RULES:
            if match(pattern, path):
                for k, v in headers.items():
                    self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)


if __name__ == "__main__":
    load_headers()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"serving {ROOT} on http://127.0.0.1:{PORT} with {len(RULES)} header rules + /bare/v3/ proxy", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
