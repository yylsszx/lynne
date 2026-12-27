"""Screenshots of Lynne for the README: start page, a web page inside Lynne, the open menu, phone width.

  python3 tests/screenshots.py <base_url> <out_dir>
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/")
OUT = sys.argv[2].rstrip("/")

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--lang=zh-CN"])
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2, locale="zh-CN", bypass_csp=True)
    page = ctx.new_page()
    page.set_default_timeout(180000)
    page.goto(BASE + "/", wait_until="load")
    page.wait_for_timeout(12000)
    page.screenshot(path=f"{OUT}/screenshot-start.png", timeout=180000)

    address = page.locator('input[aria-label="地址-bar"], input[aria-label="地址栏"]')
    address.click(no_wait_after=True)
    address.fill("https://example.com/")
    address.press("Enter")
    page.locator(".loading-bar").wait_for(state="detached", timeout=180000)
    page.wait_for_timeout(8000)
    page.screenshot(path=f"{OUT}/screenshot-web.png", timeout=180000)

    # GitHub refuses to be embedded; through the built-in proxy it opens like a normal site
    address.fill("https://github.com")
    address.press("Enter")
    page.wait_for_function("!document.querySelector('iframe') || document.querySelector('iframe').contentDocument.querySelector('h1, h2')", timeout=300000)
    page.wait_for_timeout(20000)
    page.screenshot(path=f"{OUT}/screenshot-github.png", timeout=180000)

    page.locator('button[aria-label="Lynne 菜单"]').click(no_wait_after=True)
    page.wait_for_timeout(30000)
    page.screenshot(path=f"{OUT}/screenshot-menu.png", timeout=180000)
    ctx.close()

    mobile = browser.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2, locale="zh-CN", is_mobile=True, has_touch=True)
    mp = mobile.new_page()
    mp.set_default_timeout(180000)
    mp.goto(BASE + "/", wait_until="load")
    mp.wait_for_timeout(12000)
    mp.screenshot(path=f"{OUT}/screenshot-mobile.png", timeout=180000)
    mobile.close()
    browser.close()
print("saved 5 screenshots to", OUT)
