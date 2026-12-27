"""Screenshot helper: python3 tests/shot.py <url> <out.png> [width] [height] [wait_ms] [settle_ms]

Prints console errors and page errors so a screenshot never hides a broken page.
"""
import sys
from playwright.sync_api import sync_playwright


def main():
    url, out = sys.argv[1], sys.argv[2]
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 1440
    height = int(sys.argv[4]) if len(sys.argv) > 4 else 900
    wait_ms = int(sys.argv[5]) if len(sys.argv) > 5 else 1500
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--lang=zh-CN"])
        ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1, locale="zh-CN")
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(f"[console.{m.type}] {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
        page.goto(url, wait_until="load")
        page.wait_for_timeout(wait_ms)
        page.screenshot(path=out)
        browser.close()
    print(f"saved {out}")
    for e in errors[:30]:
        print(e)
    if not errors:
        print("no console errors")


main()
