"""Focused check of the built-in proxy chain: Lynne → SW (/service/) → bare (/bare/v3/) → deny site.

  python3 tests/debug_proxy.py <base_url>
"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/")

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--lang=zh-CN"])
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="zh-CN", bypass_csp=True)
    ctx.add_init_script("localStorage.setItem('lynne.v1.settings', JSON.stringify({blockedHosts: ['127.0.0.1']}))")
    page = ctx.new_page()
    page.set_default_timeout(180000)
    page.on("console", lambda m: print("[console]", m.type, m.text[:200]))
    page.on("pageerror", lambda e: print("[pageerror]", e))
    page.goto(BASE + "/", wait_until="load")
    t0 = time.time()

    print("waiting for the proxy engine…")
    page.wait_for_function("() => window.__lynneProxyReady === true", timeout=180000)
    print("engine ready at", round(time.time() - t0, 1), "s; sw:", page.evaluate("navigator.serviceWorker.getRegistration().then(r => r ? r.active.state : null)"))

    a = page.locator('input[aria-label="地址栏"]')
    a.click(no_wait_after=True)
    a.fill("http://127.0.0.1:4104/deny")
    a.press("Enter")

    for i in range(60):
        page.wait_for_timeout(1000)
        state = page.evaluate(
            """() => {
              const f = document.querySelector('iframe');
              let inner = null, title = null, href = null;
              try {
                if (f && f.contentWindow) {
                  href = f.contentWindow.location.href;
                  title = f.contentDocument ? f.contentDocument.title : null;
                  inner = f.contentDocument ? f.contentDocument.body.innerText.slice(0, 60) : null;
                }
              } catch (e) { inner = 'ERR ' + e.name; }
              return { src: f ? f.getAttribute('src') : null, href, title, inner, addr: document.querySelector('input[aria-label=\\\"地址栏\\\"]').value };
            }"""
        )
        if state.get("inner") and "ERR" not in str(state.get("inner")):
            print("LOADED at", round(time.time() - t0, 1), "s")
            for k, v in state.items():
                print(f"  {k}: {v}")
            break
        if i % 10 == 9:
            print(round(time.time() - t0, 1), state)
    else:
        print("TIMED OUT; last state:", state)
    page.screenshot(path="/tmp/render/debug-proxy.png")
    browser.close()
