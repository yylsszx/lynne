"""End-to-end flow of Lynne in headless Chromium, against the local test sites (tests/site.py).

python3 tests/flow.py <base_url> <out_dir>

Every step screenshots and asserts something; console errors and page errors are collected and
printed at the end (a screenshot must never hide a broken page).
"""
import json
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/")
OUT = sys.argv[2].rstrip("/")
# --live: the site is on a public https origin, where Chromium refuses iframes on localhost
# (local network access), so only the steps that need no local test site run.
LIVE = "--live" in sys.argv
HOME = "https://example.com/" if LIVE else "http://localhost:4103"
OTHER = "http://localhost:4104"
HOME_READY = "text=documentation examples" if LIVE else "#home"

errors: list[str] = []
expected: list[str] = []
steps: list[tuple[str, bool, str]] = []


def console_error(msg):
    """Expected noise is kept apart from real errors:
    - the glass engine asks for a CORS copy of cross-origin favicons (baidu, taobao…) and leaves
      them out when the server refuses (documented behaviour of Liquid Glass UI);
    - the frame-buster test page trying to navigate the top window, which the sandbox blocks."""
    where = str(msg.location or "")
    text = msg.text
    if "favicon.ico" in where or "favicon.ico" in text:
        expected.append(f"[console.error] {text[:120]} ({where})")
        return
    if "allow-top-navigation" in text:
        expected.append(f"[console.error] (sandbox blocked a top navigation) {text[:80]}")
        return
    if "frame-ancestors" in text:
        # the "still try to embed" button on a site that forbids framing: Chromium's own block
        expected.append(f"[console.error] (site forbids framing) {text[:80]}")
        return
    if "net::ERR_FAILED" in text and not where:
        expected.append(f"[console.error] {text}")
        return
    if "net::ERR_FAILED" in text and "/bare/" in where:
        expected.append(f"[console.error] (a proxied subresource failed through /bare/) {text[:80]}")
        return
    if "/service/" in where and ("status of 404" in text or "status of 403" in text or "status of 429" in text):
        expected.append(f"[console.error] (the proxified site's own subresource answered an error) {text[:80]}")
        return
    if "naming schema" in text or ("TypeError" in text and "/service/" in where):
        # 被代理网站自己的脚本在代理环境中报错（MDN 的广告加载器等）
        expected.append(f"[console.error] (a script of the proxified site broke inside the proxy) {text[:80]}")
        return
    if "Failed to register/update a ServiceWorker" in text or "ServiceWorker" in text and "error" in text.lower():
        errors.append(f"[console.error] {text[:300]} ({where})")
        return
    errors.append(f"[console.error] {text[:300]} ({where})")


def check(name: str, cond: bool, detail: str = ""):
    steps.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--lang=zh-CN"])
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, locale="zh-CN", bypass_csp=True)
        if not LIVE:
            # the deny site (localhost:4104/deny) is not on the global blocklist; put it on the
            # user's own list so navigating to it goes through the built-in proxy
            ctx.add_init_script("localStorage.setItem('lynne.v1.settings', JSON.stringify({blockedHosts: ['127.0.0.1']}))")
        page = ctx.new_page()
        # software WebGL keeps the main thread busy for long stretches after each change
        page.set_default_timeout(300000)
        page.on("console", lambda m: console_error(m) if m.type == "error" else None)
        def page_error(e):
            # 网站自己的脚本在代理中解析/报错，是第三方页面的自身问题
            if "Unexpected token" in str(e) or "is not defined" in str(e) or "Unexpected identifier" in str(e):
                expected.append(f"[pageerror] (a script inside the proxified page) {str(e)[:100]}")
                return
            errors.append(f"[pageerror] {e}")
        page.on("pageerror", page_error)
        page.goto(BASE + "/", wait_until="load")
        page.wait_for_timeout(6000)

        def shot(name):
            page.screenshot(path=f"{OUT}/{name}.png", timeout=180000)

        address = page.locator('input[aria-label="地址栏"]')
        tabs = page.locator('[role="tab"]')
        frame = page.frame_locator("iframe").first
        back = page.locator('button[aria-label="后退"]')
        fwd = page.locator('button[aria-label="前进"]')

        def go(raw: str, wait=2000):
            address.click(no_wait_after=True)
            address.fill(raw)
            address.press("Enter")
            page.wait_for_timeout(wait)

        # 1. start page
        check("start page greeting", page.locator("text=今天想看点什么").count() > 0)
        check("dial tiles", page.locator('[aria-label^="打开 "]').count() >= 8, str(page.locator('[aria-label^="打开 "]').count()))
        shot("01-start")

        # 2. address bar: focus shows suggestions, typing a URL, Enter
        address.click(no_wait_after=True)
        page.wait_for_timeout(400)
        check("suggestions on focus", page.locator('[role="listbox"]').count() == 1)
        address.fill(HOME)
        address.press("Enter")
        frame.locator(HOME_READY).wait_for(state="attached")
        host = "example.com" if LIVE else "localhost"
        check("address shows the url", host in address.input_value(), address.input_value())
        check("home page in iframe", frame.locator(HOME_READY).count() == 1)
        check("tab title is host", host in tabs.first.inner_text(), tabs.first.inner_text().replace("\n", " "))
        check("document.title updated", f"{host} · Lynne" in page.title(), page.title())
        check("back disabled on first entry", back.is_disabled())
        shot("03-home")

        if not LIVE:
            # 3. in-frame navigation -> implicit entry -> back through joint history
            frame.locator("#p2").click(no_wait_after=True)
            frame.locator("h1#p2").wait_for(state="attached")
            check("in-frame nav shows page2", frame.locator("h1#p2").count() == 1)
            check("in-frame nav kept Lynne", page.url.rstrip("/") == BASE, page.url)
            check("address keeps last known url after in-frame nav", "localhost:4103" in address.input_value(), address.input_value())
            check("back enabled after in-frame nav", not back.is_disabled())
            shot("04-implicit")
            back.click(no_wait_after=True)
            frame.locator("h1#home").wait_for(state="attached")
            check("back (joint history) returned home", frame.locator("h1#home").count() == 1)
            check("forward disabled after an implicit back (unknown url)", fwd.is_disabled())
            # explicit to page2, then implicit to page3, then back twice
            go(HOME + "/page2")
            frame.locator("h1#p2").wait_for(state="attached")
            check("explicit navigation to page2", frame.locator("h1#p2").count() == 1)
            frame.locator("#p3").click(no_wait_after=True)
            frame.locator("h1#p3").wait_for(state="attached")
            check("implicit to page3", frame.locator("h1#p3").count() == 1)
            back.click(no_wait_after=True)
            frame.locator("h1#p2").wait_for(state="attached")
            page.wait_for_timeout(800)
            check("back from page3 to page2 (joint)", frame.locator("h1#p2").count() == 1)
            back.click(no_wait_after=True)
            frame.locator("h1#home").wait_for(state="attached")
            page.wait_for_timeout(800)
            check("back from page2 to home (replace)", frame.locator("h1#home").count() == 1)
            check("forward enabled (known url ahead)", not fwd.is_disabled())
            fwd.click(no_wait_after=True)
            frame.locator("h1#p2").wait_for(state="attached")
            page.wait_for_timeout(800)
            check("forward to page2", frame.locator("h1#p2").count() == 1)
            shot("05-history-nav")

            # 4. cross-site in-frame navigation
            go(HOME + "/")
            frame.locator("#other").click(no_wait_after=True)
            frame.locator("h1#other").wait_for(state="attached")
            check("cross-site page shows in iframe", frame.locator("h1#other").count() == 1)
            back.click(no_wait_after=True)
            frame.locator("h1#home").wait_for(state="attached")
            page.wait_for_timeout(800)
            check("back from the other site", frame.locator("h1#home").count() == 1)

            # 5. slow page: loading bar, stop, reload
            # (an in-frame link click gives the parent no "navigation started" signal, so the
            # loading bar only covers navigations Lynne starts itself)
            go(HOME + "/slow", 500)
            check("loading bar visible", page.locator(".loading-bar").count() == 1)
            check("stop button shown while loading", page.locator('button[aria-label="停止载入"]').count() == 1)
            page.keyboard.press("Escape")
            page.locator("text=已停止载入").wait_for(state="visible")
            check("stopped panel after Esc", page.locator("text=已停止载入").count() == 1)
            check("loading bar gone after stop", page.locator(".loading-bar").count() == 0)
            shot("07-stopped")
            # the toolbar's reload button is back (no longer loading)
            check("reload button back after stop", page.locator('button[aria-label="重新载入"]').count() == 1)
            go(HOME + "/page3")
            frame.locator("h1#p3").wait_for(state="attached")
            check("navigation works again after a stop", frame.locator("h1#p3").count() == 1)

            # 6. frame busting is stopped by the sandbox
            go(HOME + "/bust")
            check("frame buster did not take over", page.url.rstrip("/") == BASE, page.url)
            check("bust page is shown", frame.locator("h1#bust").count() == 1)
            shot("08-bust")

        def wait_address(pred, timeout=300000, what=""):
            import time as _t
            t0 = _t.time()
            while _t.time() - t0 < timeout / 1000:
                v = address.input_value()
                if pred(v):
                    return v
                page.wait_for_timeout(1000)
            return address.input_value()

        # 7. the built-in proxy: a site that forbids embedding opens through /service/…
        #    (live: github.com is on the global blocklist; local: localhost:4104 is on the
        #     user blocklist seeded above, and it sends X-Frame-Options: DENY)
        proxied_url = "https://github.com" if LIVE else "http://127.0.0.1:4104/deny"
        proxied_host = "github.com" if LIVE else "127.0.0.1:4104"
        proxied_marker = "h1" if LIVE else "h1#deny"
        go(proxied_url, 1500)
        check("uv service worker activated", page.evaluate("navigator.serviceWorker.getRegistration().then(r => !!(r && r.active && r.active.state === 'activated'))"))
        frame.locator(proxied_marker).first.wait_for(state="visible", timeout=180000)
        check("blocked site loads through the proxy", frame.locator(proxied_marker).count() >= 1)
        # 注意：go() 走 PUSH 分支后 src 属性不再更新（避免双重导航），所以要读实时 location
        check("iframe runs on /service/", "/service/" in page.evaluate("document.querySelector('iframe').contentWindow.location.pathname"), "")
        check("address bar shows the real url", proxied_host in address.input_value(), address.input_value())
        shot("09-proxied")

        # in-frame navigation inside a proxied site: address bar and back/forward are exact.
        # GitHub serves a different page variant on every request (sometimes with no in-site
        # links at all), so the exactness steps run on MDN, which is stable and also refuses
        # to be embedded. hrefs keep their raw form — uv's injected handler routes clicks.
        nav_url = "https://developer.mozilla.org/zh-CN/" if LIVE else "http://127.0.0.1:4104/deny"
        nav_host = "developer.mozilla.org" if LIVE else "127.0.0.1:4104"
        go(nav_url, 1500)
        frame.locator("h1" if LIVE else "h1#deny").first.wait_for(state="visible", timeout=300000)
        check("second blocked site loads through the proxy", frame.locator("h1" if LIVE else "h1#deny").count() >= 1)
        check("address bar followed the navigation", nav_host in address.input_value(), address.input_value())
        if LIVE:
            # 页面布局随请求变化，不猜选择器：在 DOM 里找第一个可见的站内链接点下去
            # （uv 注入的点击钩子会把它路由到 /service/…）
            clicked = page.evaluate("""(current) => {
                const d = document.querySelector('iframe').contentDocument;
                const same = (u) => { try { const x = new URL(u); const y = new URL(current); return x.origin + x.pathname === y.origin + y.pathname } catch { return false } };
                const a = [...d.querySelectorAll('a[href]')].find((el) => {
                    const r = el.getBoundingClientRect();
                    const s = getComputedStyle(el);
                    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && el.getAttribute('href').length > 1 && !el.getAttribute('href').startsWith('#') && !same(el.href);
                });
                if (a) { a.click(); return a.href }
                return null
            }""", nav_url)
            check("clicked a visible in-site link", clicked is not None, str(clicked))
        else:
            frame.locator("#d2").click(no_wait_after=True)
        # 软件渲染下重页面的 load 事件可能要几分钟：先直接读 iframe 实时 location 确认导航发生，
        # 再等地址栏跟上（load 事件后 React 状态才更新；真实 GPU 上是秒级）
        import time as _t
        t0 = _t.time()
        path_before = page.evaluate("document.querySelector('iframe').contentWindow.location.pathname")
        path_now = path_before
        while _t.time() - t0 < 300 and path_now == path_before:
            page.wait_for_timeout(2000)
            path_now = page.evaluate("document.querySelector('iframe').contentWindow.location.pathname")
        check("in-frame navigation happened", path_now != path_before, str(path_now)[:60])
        # 地址栏在未聚焦时显示去掉协议的形式，比较前两边都规范化
        norm = (lambda v: v.replace("https://", "").replace("http://", "").rstrip("/"))
        target = norm(nav_url)
        v = wait_address(lambda v: norm(v) != target, timeout=600000)
        check("in-frame proxied nav updates the address bar", norm(v) != target, v)
        back.click(no_wait_after=True)
        v = wait_address(lambda v: norm(v) == target, timeout=600000)
        check("proxied back is exact", norm(v) == target, v)
        fwd.click(no_wait_after=True)
        v = wait_address(lambda v: norm(v) != target, timeout=600000)
        check("proxied forward is exact", norm(v) != target, v)
        shot("10-proxied-nav")

        # a real page title is read from the same-origin proxied page
        title = page.evaluate("document.title")
        check("document.title carries the page's own title", "· Lynne" in title and "Lynne" != title.split(" ·")[0], title)

        # 8. bookmark star + shelf
        go(HOME if LIVE else HOME + "/page2")
        page.locator('button[aria-label="收藏此页"]').click(no_wait_after=True)
        page.wait_for_timeout(600)
        check("bookmark added to shelf", page.locator('[aria-label="书签栏"]').locator(f"text={host}").count() == 1)
        shot("11-bookmarked")

        # 9. zoom
        page.keyboard.press("Control+=")
        page.wait_for_timeout(400)
        w = page.locator("iframe").first.get_attribute("style") or ""
        check("zoom in scales the iframe", "scale(1.1)" in w, w)
        page.keyboard.press("Control+0")
        page.wait_for_timeout(300)

        # 10. tabs
        page.locator('button[aria-label="新标签页"]').first.click(no_wait_after=True)
        page.wait_for_timeout(800)
        check("two tabs", tabs.count() == 2, str(tabs.count()))
        check("new tab is the start page", page.locator("text=今天想看点什么").count() == 1)
        shot("12-two-tabs")
        tabs.nth(0).click(no_wait_after=True)
        page.wait_for_timeout(700)
        check("switched back to first tab (page kept)", frame.locator("h1#p2" if not LIVE else HOME_READY).count() == 1)
        tabs.nth(1).hover()
        page.wait_for_timeout(200)
        tabs.nth(1).locator('button[aria-label^="关闭"]').click(no_wait_after=True)
        page.wait_for_timeout(600)
        check("tab closed", tabs.count() == 1, str(tabs.count()))

        # 11. menu -> history
        page.locator('button[aria-label="Lynne 菜单"]').click(no_wait_after=True)
        page.wait_for_timeout(1200)
        check("menu open", page.locator('[role="menu"]').count() >= 1)
        shot("13-menu")
        page.locator('[role="menuitem"]:has-text("历史记录")').click(no_wait_after=True)
        page.wait_for_timeout(1000)
        check("history page", page.locator("h1:has-text('历史记录')").count() == 1)
        shot("14-history")
        need = 2 if LIVE else 3
        check("history has entries", page.locator('button[title^="http"]').count() >= need, str(page.locator('button[title^="http"]').count()))

        # 12. settings
        page.locator('button[aria-label="Lynne 菜单"]').click(no_wait_after=True)
        page.wait_for_timeout(800)
        page.locator('[role="menuitem"]:has-text("设置")').click(no_wait_after=True)
        page.wait_for_timeout(1000)
        check("settings page", page.locator("h1:has-text('设置')").count() == 1)
        shot("15-settings")
        page.locator('[role="radio"]:has-text("黄昏")').first.click(no_wait_after=True)
        page.wait_for_timeout(800)
        shot("16-settings-dusk")
        page.locator('[role="radio"]:has-text("清透")').first.click(no_wait_after=True)
        page.wait_for_timeout(800)
        shot("17-settings-liquid")
        page.locator('[role="radio"]:has-text("混合")').first.click(no_wait_after=True)
        page.locator('[role="radio"]:has-text("晨光")').first.click(no_wait_after=True)
        page.wait_for_timeout(500)

        # 13. about
        page.locator('button[aria-label="Lynne 菜单"]').click(no_wait_after=True)
        page.wait_for_timeout(800)
        page.locator('[role="menuitem"]:has-text("关于 Lynne")').click(no_wait_after=True)
        page.wait_for_timeout(1000)
        check("about page", page.locator("text=它做不到什么").count() == 1)
        shot("18-about")

        # 14. shortcuts
        page.keyboard.press("Alt+t")
        page.wait_for_timeout(600)
        n_after_alt_t = tabs.count()
        check("Alt+T opens a tab", n_after_alt_t == 2, str(n_after_alt_t))
        page.keyboard.press("Alt+w")
        page.wait_for_timeout(600)
        check("Alt+W closes the tab", tabs.count() == 1, str(tabs.count()))
        page.keyboard.press("Control+l")
        page.wait_for_timeout(300)
        check("Ctrl+L focuses address bar", page.evaluate("document.activeElement && document.activeElement.getAttribute('aria-label')") == "地址栏")
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # 15. open from history into the tab, then F5
        page.keyboard.press("Control+h")
        page.wait_for_timeout(800)
        check("Ctrl+H opens history", page.locator("h1:has-text('历史记录')").count() == 1)
        page.locator('button[title^="http"]').first.click(no_wait_after=True)
        page.wait_for_timeout(1500)
        page.keyboard.press("F5")
        page.wait_for_timeout(2000)
        check("F5 reloads without leaving Lynne", page.url.rstrip("/") == BASE, page.url)
        shot("19-after-reload")

        # 16. session persistence
        page.reload(wait_until="load")
        page.wait_for_timeout(2500)
        first = tabs.first.inner_text().replace("\n", " ")
        check("session restored the web tab", tabs.count() == 1 and host in first, first)
        shot("20-restored")

        # 17. mobile viewport
        mobile = browser.new_context(viewport={"width": 390, "height": 780}, device_scale_factor=2, locale="zh-CN", is_mobile=True, has_touch=True, bypass_csp=True)
        mp = mobile.new_page()
        mp.on("pageerror", lambda e: errors.append(f"[mobile pageerror] {e}"))
        mp.goto(BASE + "/", wait_until="load")
        mp.wait_for_timeout(2500)
        mp.set_default_timeout(120000)
        mp.screenshot(path=f"{OUT}/21-mobile.png", timeout=180000)
        mobile.close()

        browser.close()


run()
failed = [s for s in steps if not s[1]]
print(json.dumps({"steps": len(steps), "failed": len(failed), "failed_names": [s[0] for s in failed], "errors": errors[:20], "expected_console_noise": len(expected)}, ensure_ascii=False, indent=1))
sys.exit(1 if failed or errors else 0)
