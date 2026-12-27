"""Focused debug of the Esc-stop step inside the full flow (raw tab, slow page)."""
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
    page.on("console", lambda m: print("[console]", m.type, m.text[:150]) if ("error" in m.type or "lynne" in m.text) else None)
    page.goto(BASE + "/", wait_until="load")
    page.wait_for_function("() => window.__lynneProxyReady === true", timeout=180000)
    print("engine ready at", round(time.time() % 1000, 1))

    a = page.locator('input[aria-label="地址栏"]')
    a.click(no_wait_after=True)
    a.fill("http://localhost:4103/slow")
    a.press("Enter")
    page.wait_for_timeout(600)
    print("after go(slow): bar=", page.locator(".loading-bar").count(), "stopbtn=", page.locator('button[aria-label="停止载入"]').count(),
          "active=", page.evaluate("document.activeElement && (document.activeElement.tagName + '/' + document.activeElement.getAttribute('aria-label'))"))
    # instrument keydown
    page.evaluate("window.__keys = []; window.addEventListener('keydown', e => window.__keys.push(e.key), true)")
    page.keyboard.press("Escape")
    print("escape pressed")
    for i in range(20):
        page.wait_for_timeout(1000)
        stopped = page.locator("text=已停止载入").count()
        bar = page.locator(".loading-bar").count()
        if i % 3 == 0 or stopped:
            print(round(time.time() % 1000, 1), "stopped:", stopped, "bar:", bar, "keys:", page.evaluate("window.__keys"), "iframe:", page.locator("iframe").count())
        if stopped:
            break
    browser.close()
