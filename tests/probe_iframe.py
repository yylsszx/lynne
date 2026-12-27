"""Probe: what a parent page can observe about a cross-origin <iframe> in Chromium.

Serves three local origins:
  4101  the "browser" page that embeds the others
  4102  a site that sends X-Frame-Options: DENY
  4103  a plain site with links (no XFO), a frame-busting variant and a CSP frame-ancestors variant
  4104  a site that only speaks CSP frame-ancestors 'none'
"""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

PARENT = 4101
DENY = 4102
PLAIN = 4103
CSP_NONE = 4104

PAGE = """<!doctype html><meta charset=utf-8><title>parent</title>
<body>
<script>
window.report = {};
function probe(id) {
  const f = document.getElementById(id);
  const w = f.contentWindow;
  const out = { id, src: f.src };
  try { out.doc = f.contentDocument === null ? null : (f.contentDocument.URL + ' | ' + f.contentDocument.body?.innerText?.slice(0, 80)); } catch (e) { out.doc = 'ERR ' + e.name; }
  try { out.length = w.length; } catch (e) { out.length = 'ERR ' + e.name; }
  try { out.frames_is_self = w.frames === w; } catch (e) { out.frames_is_self = 'ERR ' + e.name; }
  try { out.location_replace = typeof w.location.replace; } catch (e) { out.location_replace = 'ERR ' + e.name; }
  try { out.history = typeof w.history; } catch (e) { out.history = 'ERR ' + e.name; }
  try { out.stop = typeof w.stop; } catch (e) { out.stop = 'ERR ' + e.name; }
  try { out.reload = typeof w.location.reload; } catch (e) { out.reload = 'ERR ' + e.name; }
  return out;
}
window.results = [];
function watch(id) {
  const f = document.getElementById(id);
  const t0 = performance.now();
  f.addEventListener('load', () => { try { results.push({ id, ev: 'load', ms: Math.round(performance.now() - t0), ...probe(id) }); } catch (e) { results.push({ id, ev: 'load-ERR', err: String(e) }); } });
  f.addEventListener('error', (e) => { results.push({ id, ev: 'error', ms: Math.round(performance.now() - t0) }); });
}
for (const id of ['deny', 'plain', 'csp', 'deny_sandbox', 'plain_sandbox']) watch(id);
</script>
<iframe id="deny" src="http://localhost:4102/"></iframe>
<iframe id="deny_sandbox" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" src="http://localhost:4102/"></iframe>
<iframe id="plain" src="http://localhost:4103/"></iframe>
<iframe id="plain_sandbox" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" src="http://localhost:4103/"></iframe>
<iframe id="csp" src="http://localhost:4104/"></iframe>
</body>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):  # quiet
        pass

    def do_GET(self):
        port = self.server.server_address[1]
        status, headers, body = 200, {}, b""
        if port == PARENT:
            body = PAGE.encode()
        elif port == DENY:
            headers["X-Frame-Options"] = "DENY"
            body = b"<!doctype html><title>deny</title><h1>XFO DENY site</h1>"
        elif port == CSP_NONE:
            headers["Content-Security-Policy"] = "frame-ancestors 'none'"
            body = b"<!doctype html><title>csp</title><h1>CSP none site</h1>"
        elif port == PLAIN:
            if self.path.startswith("/bust"):
                body = b"""<!doctype html><title>bust</title><h1>frame buster</h1>
<script>try { if (top !== self) { top.location = self.location; } } catch (e) { document.title = 'bust-blocked:' + e.name; }</script>"""
            elif self.path.startswith("/page2"):
                body = b"<!doctype html><title>page two</title><h1>Page two</h1><p><a href='/'>back home</a></p>"
            elif self.path.startswith("/blank"):
                status = 204
            else:
                body = b"""<!doctype html><title>plain home</title><h1>Plain site home</h1>
<p><a id="p2" href="/page2">to page two</a> <a id="r2" href="/page2" target="_self">page two (self)</a></p>"""
        else:
            status = 404
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in headers.items():
            self.send_header(k, v)
        self.end_headers()
        if body:
            self.wfile.write(body)


def serve(port):
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    for p in (PARENT, DENY, PLAIN, CSP_NONE):
        serve(p)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        page = browser.new_page()
        page.goto(f"http://localhost:{PARENT}/")
        page.wait_for_timeout(2500)
        page.on('console', lambda m: print('  [console]', m.type, m.text))
        page.on('pageerror', lambda e: print('  [pageerror]', e))
        results = page.evaluate("window.results")
        print("sub_frame resource entries:", json.dumps(page.evaluate("performance.getEntriesByType('resource').filter(e => e.initiatorType === 'iframe' || e.initiatorType === 'sub_frame').map(e => ({ n: e.name, s: e.responseStatus, t: e.transferSize }))"), ensure_ascii=False))
        print("=== load events observed from the parent ===")
        for r in results:
            print(json.dumps(r, ensure_ascii=False))
        print("=== probe all (after load) ===")
        for i in ["deny", "deny_sandbox", "plain", "plain_sandbox", "csp"]:
            print(json.dumps(page.evaluate(f"probe('{i}')"), ensure_ascii=False))
        # WebGL2 availability in this headless Chromium
        print("=== webgl2 ===", page.evaluate("(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); if (!gl) return null; const d = gl.getExtension('WEBGL_debug_renderer_info'); return { version: gl.getParameter(gl.VERSION), renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) }; })()"))
        # cross-origin location.replace on a sandboxed iframe
        print("=== location.replace cross-origin on plain_sandbox ===")
        ok = page.evaluate("""() => { try { document.getElementById('plain_sandbox').contentWindow.location.replace('http://localhost:4103/page2'); return 'called'; } catch (e) { return 'ERR ' + e.name + ': ' + e.message; } }""")
        print(ok)
        page.wait_for_timeout(1500)
        print("results after replace:", json.dumps(page.evaluate("window.results.slice(-1)"), ensure_ascii=False))
        print("history.length:", page.evaluate("history.length"))
        # frame buster inside sandbox vs without
        print("=== frame buster ===")
        page.evaluate("""() => { const a = document.createElement('iframe'); a.id='bust_plain'; a.src='http://localhost:4103/bust'; document.body.appendChild(a); const b = document.createElement('iframe'); b.id='bust_sandbox'; b.setAttribute('sandbox','allow-scripts allow-same-origin'); b.src='http://localhost:4103/bust'; document.body.appendChild(b); }""")
        page.wait_for_timeout(2000)
        print("parent URL after buster:", page.url)
        print("bust_plain title:", page.evaluate("(() => { try { return document.getElementById('bust_plain').contentDocument.title } catch (e) { return 'ERR ' + e.name } })()"))
        print("bust_sandbox title:", page.evaluate("(() => { try { return document.getElementById('bust_sandbox').contentDocument.title } catch (e) { return 'ERR ' + e.name } })()"))
        # implicit navigation then history.back()
        print("=== implicit nav + joint history back ===")
        page.evaluate("""() => { window.n = 0; const f = document.getElementById('plain'); f.addEventListener('load', () => { window.n++; window.lastLoad = performance.now(); }); }""")
        # click the link inside the cross-origin iframe: cannot click inside; navigate via location.href setter instead (same as a user click for history purposes)
        page.evaluate("document.getElementById('plain').contentWindow.location.href = 'http://localhost:4103/page2?via=href'")
        page.wait_for_timeout(1200)
        n1 = page.evaluate("window.n")
        hl1 = page.evaluate("history.length")
        page.evaluate("history.back()")
        page.wait_for_timeout(1200)
        n2 = page.evaluate("window.n")
        print(f"loads after href-nav: {n1}, history.length {hl1}; after history.back(): loads {n2}, parent url {page.url}")
        browser.close()


if __name__ == "__main__":
    main()
