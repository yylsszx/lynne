"""A tiny, controllable test site for Lynne's flow test.

  python3 tests/site.py            (serves on 127.0.0.1:4103 and 127.0.0.1:4104)

  4103  "home" site: /          links to /page2 and to the other site
                    /page2     a second page
                    /page3     a third page
                    /slow      answers after 6 s (for the loading bar and Stop)
                    /bust      tries to navigate the top window (frame busting)
  4104  "other" site: /         a page on another origin
"""
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOME = 4103
OTHER = 4104

HOME_PAGE = """<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>测试站首页</title>
<style>body{font-family:system-ui;margin:3rem auto;max-width:40rem;color:#333}a{color:#b4593b}</style>
<h1 id="home">测试站 · 首页</h1>
<p>这是 Lynne 流程测试用的本地站点。</p>
<ul>
<li><a id="p2" href="/page2">第二页</a></li>
<li><a id="p3" href="/page3">第三页</a></li>
<li><a id="other" href="http://localhost:%d/">另一个站点（跨站跳转）</a></li>
<li><a id="slow" href="/slow">慢速页面（45 秒）</a></li>
<li><a id="bust" href="/bust">试图顶掉顶层的页面</a></li>
</ul></body>""" % OTHER

PAGE2 = """<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>第二页</title>
<style>body{font-family:system-ui;margin:3rem auto;max-width:40rem;color:#333}a{color:#b4593b}</style>
<h1 id="p2">第二页</h1><p>你是从首页点过来的。</p>
<p><a id="p3" href="/page3">去第三页</a> · <a id="home" href="/">回首页</a></p>
<script>document.title = '第二页（脚本改过）'</script>
</body>"""

PAGE3 = """<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>第三页</title>
<style>body{font-family:system-ui;margin:3rem auto;max-width:40rem;color:#333}a{color:#b4593b}</style>
<h1 id="p3">第三页</h1><p>history.length 里有它的条目。</p><p><a id="home" href="/">回首页</a></p></body>"""

BUST = """<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>bust</title>
<h1 id="bust">防嵌入脚本页</h1><p>如果 Lynne 还在，说明沙箱起作用了。</p>
<script>try { if (top !== self) { top.location = self.location; } } catch (e) { document.body.dataset.bust = 'blocked:' + e.name; }</script>
</body>"""

OTHER_PAGE = """<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>另一个站点</title>
<style>body{font-family:system-ui;margin:3rem auto;max-width:40rem;color:#333}a{color:#b4593b}</style>
<h1 id="other">另一个站点（端口 %d）</h1><p>跨站跳转成功，地址栏读不到这个地址是正常的。</p>
<p><a id="home" href="http://localhost:%d/">回测试站首页</a></p></body>""" % (OTHER, HOME)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        port = self.server.server_address[1]
        status, body = 200, b""
        if port == OTHER:
            body = OTHER_PAGE.encode()
        elif self.path.startswith("/page2"):
            body = PAGE2.encode()
        elif self.path.startswith("/page3"):
            body = PAGE3.encode()
        elif self.path.startswith("/bust"):
            body = BUST.encode()
        elif self.path.startswith("/slow"):
            time.sleep(45)
            body = "<!doctype html><meta charset=utf-8><h1 id=slow>慢速页面终于到了</h1>".encode()
        elif self.path.startswith("/"):
            body = HOME_PAGE.encode()
        else:
            status = 404
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


def serve(port):
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


if __name__ == "__main__":
    serve(HOME)
    serve(OTHER)
    print("test sites on", HOME, "and", OTHER, flush=True)
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        sys.exit(0)
