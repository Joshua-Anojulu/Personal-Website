#!/usr/bin/env python3
"""Browser smoke test: the page loads, the chart paints, and nothing throws.

Needs:  pip install playwright pillow  &&  python -m playwright install chromium
Run from the repository root:  python3 tests/smoke.py

It serves the repository on a local port, blocks every request that leaves the machine
(so a slow font server cannot fail the test), and checks at a desktop and a phone width:
  - no uncaught JavaScript error
  - WebGL initialised (the page did not fall back to its `no-gl` still)
  - the chart canvas is not one flat colour
  - the chart changes when the page is scrolled
and, with reduced motion requested, that a preview button stays hidden if the page has one.
"""
from __future__ import annotations

import functools
import http.server
import io
import sys
import threading
from pathlib import Path

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
VIEWPORTS = {"desktop": (1280, 800), "phone": (390, 844)}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args) -> None:      # keep the test output to the results
        pass


def serve() -> tuple[http.server.ThreadingHTTPServer, str]:
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/"


def shot(page) -> Image.Image:
    return Image.open(io.BytesIO(page.locator("#sea").screenshot())).convert("RGB")


def check(browser, base: str, name: str, size: tuple[int, int], reduced: bool) -> list[str]:
    problems: list[str] = []
    context = browser.new_context(
        viewport={"width": size[0], "height": size[1]},
        reduced_motion="reduce" if reduced else "no-preference",
    )
    page = context.new_page()
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
    errors: list[str] = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(base, wait_until="load")
    page.wait_for_selector("#sea", state="attached")
    page.wait_for_timeout(4000)          # let the opening sequence settle

    label = f"{name}{' (reduced motion)' if reduced else ''}"
    if errors:
        problems.append(f"{label}: uncaught error: {errors[0]}")
    if page.evaluate("document.documentElement.classList.contains('no-gl')"):
        problems.append(f"{label}: WebGL did not initialise (page fell back to no-gl)")
    # A preview button is optional. If the page has one, it must follow the motion setting.
    hidden = page.evaluate("document.getElementById('play') ? document.getElementById('play').hidden : null")
    if hidden is not None:
        if reduced and hidden is False:
            problems.append(f"{label}: preview button is shown although reduced motion was requested")
        if not reduced and hidden is True:
            problems.append(f"{label}: preview button is hidden")

    if not page.locator("#sea").is_visible():
        problems.append(f"{label}: the chart canvas is not visible")
    else:
        first = shot(page)
        spread = max(ImageStat.Stat(first).stddev)
        if spread < 4:
            problems.append(f"{label}: the chart canvas is one flat colour (stddev {spread:.1f})")
        if not reduced:
            seen = len(errors)
            page.evaluate("window.scrollTo(0, document.body.scrollHeight * 0.5)")
            page.wait_for_timeout(2500)
            second = shot(page)
            if first.size == second.size and ImageChops.difference(first, second).getbbox() is None:
                problems.append(f"{label}: the chart did not change after scrolling")
            if len(errors) > seen:
                problems.append(f"{label}: uncaught error after scrolling: {errors[-1]}")
    context.close()
    print(("FAIL " if problems else "ok   ") + label)
    return problems


def main() -> int:
    server, base = serve()
    problems: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        for name, size in VIEWPORTS.items():
            problems += check(browser, base, name, size, reduced=False)
        problems += check(browser, base, "desktop", VIEWPORTS["desktop"], reduced=True)
        browser.close()
    server.shutdown()
    for line in problems:
        print("PROBLEM:", line)
    print("smoke test:", "FAILED" if problems else "passed")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
