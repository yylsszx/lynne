"""Focused check: when do <iframe> load events fire, and can a listener attached after insertion see them?"""
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        body = b"<!doctype html><title>site</title><h1>hello</h1>"
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", 4105), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    html = """<!doctype html><meta charset=utf-8><body>
<script>window.loads = []; window.errs = []; window.addEventListener('error', e => errs.push(String(e.message)));</script>
<iframe id=a src="http://localhost:4105/"></iframe>
<script>
document.getElementById('a').addEventListener('load', () => loads.push({ t: Math.round(performance.now()), doc: (() => { try { return document.getElementById('a').contentDocument === null ? 'null' : 'doc:' + document.getElementById('a').contentDocument.URL } catch (e) { return 'ERR' } })() }));
</script>
</body>"""
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        p = b.new_page()
        p.on("console", lambda m: print("[console]", m.type, m.text))
        p.on("pageerror", lambda e: print("[pageerror]", e))
        p.route("http://localhost:4101/", lambda r: r.fulfill(status=200, content_type="text/html", body=html))
        p.goto("http://localhost:4101/")
        p.wait_for_timeout(1500)
        print("loads (listener attached after insertion):", p.evaluate("window.loads"), "errs:", p.evaluate("window.errs"))
        # second navigation via location.replace
        p.evaluate("document.getElementById('a').contentWindow.location.replace('http://localhost:4105/?x=1')")
        p.wait_for_timeout(1000)
        print("after replace:", p.evaluate("window.loads"))
        # src re-assignment to same value: does it reload?
        p.evaluate("document.getElementById('a').src = 'http://localhost:4105/?x=1'")
        p.wait_for_timeout(1000)
        print("after same-src assignment:", p.evaluate("window.loads"), "history.length", p.evaluate("history.length"))
        b.close()


main()
