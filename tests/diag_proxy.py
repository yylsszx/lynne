"""One-off diagnosis: why the proxy engine fails to come up on the local dist server."""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/")

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    ctx = browser.new_context(viewport={"width": 900, "height": 700}, bypass_csp=True)
    page = ctx.new_page()
    page.on("console", lambda m: print("[console]", m.type, m.text[:200]) if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: print("[pageerror]", str(e)[:400]))
    page.goto(BASE + "/", wait_until="load")
    page.wait_for_timeout(1500)

    print("1. static file headers")
    for path in ["/sw.js", "/uv.bundle.js", "/bare-mux/worker.js"]:
        status = page.evaluate(f"fetch('{path}', {{method: 'HEAD'}}).then(r => [r.status, r.headers.get('content-type'), (r.headers.get('content-security-policy')||'').slice(0,80)])")
        print("  ", path, status)

    print("2. localStorage on the main page")
    try:
        print("  ", page.evaluate("(() => { try { localStorage.setItem('x','1'); return 'ok ' + localStorage.getItem('x') } catch (e) { return 'ERR ' + e.name + ' ' + e.message } })()"))
    except Exception as e:
        print("   evaluate failed:", e)

    print("3. manual uv.bundle.js script load")
    print("  ", page.evaluate("new Promise(res => { const s = document.createElement('script'); s.src = '/uv.bundle.js'; s.onload = () => res('loaded; Ultraviolet=' + typeof self.Ultraviolet + '; codec=' + typeof (self.Ultraviolet && Ultraviolet.codec && Ultraviolet.codec.xor)); s.onerror = () => res('onerror'); document.head.appendChild(s) })"))

    print("4. uv.config.js load")
    print("  ", page.evaluate("new Promise(res => { const s = document.createElement('script'); s.src = '/uv.config.js'; s.onload = () => res('config=' + JSON.stringify(Object.keys(self.__uv$config||{}))); s.onerror = () => res('onerror'); document.head.appendChild(s) })"))

    print("5. manual SW registration")
    print("  ", page.evaluate("navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(r => 'ok state=' + (r.installing||r.waiting||r.active||{}).state + ' script=' + r.installing?.scriptURL).catch(e => 'ERR ' + e.name + ': ' + e.message)"))
    page.wait_for_timeout(3000)
    print("   registrations:", page.evaluate("navigator.serviceWorker.getRegistrations().then(rs => rs.map(r => [r.scope, r.active && r.active.state]))"))
    try:
        print("   sw messages:", page.evaluate("""new Promise(res => { navigator.serviceWorker.addEventListener('message', m => res('SW said: ' + JSON.stringify(m.data).slice(0,200))); setTimeout(() => res('no message'), 3000) })"""))
    except Exception:
        pass

    print("6. dynamic import of bare-mux")
    print("  ", page.evaluate("import('/bare-mux/index.mjs').then(m => 'ok exports=' + Object.keys(m).join(',')).catch(e => 'ERR ' + e.message)"))

    print("7. SharedWorker creation")
    print("  ", page.evaluate("""(() => { try { const w = new SharedWorker('/bare-mux/worker.js'); return 'created ' + (w.port ? 'with port' : 'no port') } catch (e) { return 'ERR ' + e.name + ': ' + e.message } })()"""))

    print("8. full engine sequence (register → connection → setTransport)")
    print("  ", page.evaluate("""async () => {
      try {
        await navigator.serviceWorker.ready
        const mod = await import('/bare-mux/index.mjs')
        const conn = new mod.BareMuxConnection('/bare-mux/worker.js')
        await conn.setTransport('/bare3/index.mjs', [location.origin + '/bare/'])
        return 'setTransport ok; transport=' + await conn.getTransport()
      } catch (e) { return 'ERR ' + e.name + ': ' + e.message }
    }"""))

    print("9. encode a service URL and load it in an iframe")
    print("  ", page.evaluate("""async () => {
      try {
        const svc = __uv$config.prefix + __uv$config.encodeUrl('http://localhost:4104/deny')
        const f = document.createElement('iframe')
        f.src = svc
        f.style.cssText = 'width:600px;height:400px'
        document.body.appendChild(f)
        await new Promise((res) => { f.onload = res; setTimeout(res, 30000) })
        await new Promise(r => setTimeout(r, 3000))
        try { return 'loaded; href=' + f.contentWindow.location.href + '; title=' + f.contentDocument.title + '; h1=' + !!f.contentDocument.querySelector('h1#deny') } catch (e) { return 'loaded but read ERR ' + e.name }
      } catch (e) { return 'ERR ' + e.message }
    }"""))
    page.wait_for_timeout(1500)
    browser.close()
