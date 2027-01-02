"""The page as a visitor has it: in Chrome, with the chart drawn.

    pip install -r tests/browser/requirements.txt
    python -m pytest tests/browser

It uses the Chrome that is installed. CHROME_PATH names another one. Only this machine is asked
for anything, so the page shows in the fonts it falls back to.
"""
from __future__ import annotations

import functools
import io
import os
import re
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import pytest
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SOFTWARE_GRAPHICS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]

# Writes down what the script hands to the graphics card: how many iterations, and where on the chart.
LISTEN = """
window.handed = {};
const gl = WebGLRenderingContext.prototype, find = gl.getUniformLocation;
gl.getUniformLocation = function (program, name) {
  const place = find.call(this, program, name);
  if (place) place.called = name;
  return place;
};
for (const set of ['uniform1f', 'uniform2f']) {
  const original = gl[set];
  gl[set] = function (place, ...values) {
    if (place) window.handed[place.called] = values;
    return original.call(this, place, ...values);
  };
}
"""
NO_GRAPHICS = "HTMLCanvasElement.prototype.getContext = () => null;"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@pytest.fixture(scope="module")
def site():
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()


@pytest.fixture(scope="module")
def browser():
    path = os.environ.get("CHROME_PATH")
    with sync_playwright() as p:
        browser = p.chromium.launch(args=SOFTWARE_GRAPHICS,
                                    **({"executable_path": path} if path else {"channel": "chrome"}))
        yield browser
        browser.close()


@pytest.fixture
def visit(site, browser):
    """Opens the page. `page.asked` holds the address of every request, `page.problems` every error."""
    opened = []

    def visit(width=1280, height=900, script=None, without=None, **options):
        context = browser.new_context(viewport={"width": width, "height": height}, **options)
        opened.append(context)
        page = context.new_page()
        page.asked, page.problems = [], []
        page.on("request", lambda request: page.asked.append(request.url))
        page.on("pageerror", lambda error: page.problems.append(str(error)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(site)
                   and not (without and route.request.url.endswith(without)) else route.abort())
        if script:
            page.add_init_script(script)
        page.goto(site)
        return page

    yield visit
    for context in opened:
        context.close()


def read_to(page, selector):
    """Scroll until the script takes this entry for the one being read, and let the chart settle."""
    page.evaluate("""selector => {
        document.documentElement.style.scrollBehavior = 'auto';
        const found = document.querySelectorAll(selector), entry = found[found.length - 1];
        const line = innerHeight * (matchMedia('(min-width: 62rem)').matches ? 0.34 : 0.4);
        scrollTo(0, entry.getBoundingClientRect().top + scrollY - line + 2);
    }""", selector)
    page.wait_for_timeout(600)


def picture(page):
    return np.asarray(Image.open(io.BytesIO(page.screenshot())).convert("RGB")).astype(float)


# --- the chart --------------------------------------------------------------

def smooth_level(c, most):
    """When each point runs away, worked out here once more, and not with the code of the site."""
    level, z, out = np.full(c.shape, np.inf), np.zeros_like(c), np.zeros(c.shape, bool)
    for i in range(1, most + 1):
        z = np.where(out, 0, z * z + c)
        gone = ~out & (abs(z) > 256)
        level[gone] = i - np.log2(np.log2(abs(z[gone])))
        out |= gone
    return level


@pytest.mark.parametrize("last_entry, iterations", [
    ('[data-pass="1"] [data-node]', 3), ('[data-pass="2"] [data-node]', 24), ('[data-pass="3"] [data-of] li', 87),
])
def test_the_chart_on_the_screen_is_the_set_after_that_many_iterations(visit, last_entry, iterations):
    """The numbers in the survey log come from one piece of code and the picture from another."""
    page = visit(script=LISTEN, reduced_motion="reduce")
    read_to(page, last_entry)
    page.add_style_tag(content=".page { visibility: hidden !important }")
    handed, seen = page.evaluate("window.handed"), picture(page)
    assert handed["uN"] == [iterations]
    assert page.text_content("[data-row].here td") == str(iterations)

    height, width, _ = seen.shape
    across, up = np.meshgrid(np.arange(width) + 0.5, height - np.arange(height) - 0.5)
    (x, y), (re, im), (scale,) = handed["uOrigin"], handed["uCenter"], handed["uUpp"]
    points = (re - (up - y) * scale) + 1j * (im + (across - x) * scale)
    land = smooth_level(points, iterations + 6) > iterations
    assert 60_000 < land.sum() < land.size / 2
    assert not (land[[0, -1]].any() or land[:, [0, -1]].any()), "the whole island has to fit into the window"

    warm = seen[..., 0] > seen[..., 2] + 4     # land is buff or green, with more red than blue, and water is blue
    # Right at the coast two machines may differ by a few pixels. With 1.002 c in the shader it is more than 900.
    flooded, drained = (land & ~warm).sum(), (~land & warm).sum()
    assert drained < 200, f"{drained} pixels of water look like land"
    assert flooded < 0.02 * land.sum(), f"{flooded} of {land.sum()} pixels of land look like water, and not only the thin lines"
    assert page.problems == []


def test_the_page_opens_by_growing_the_island_to_the_last_count(visit):
    page = visit(script=LISTEN)
    page.wait_for_function("window.handed.uN && window.handed.uN[0] > 2 && window.handed.uN[0] < 70", timeout=10_000)
    page.wait_for_function("Math.abs(window.handed.uN[0] - 87) < 0.01", timeout=15_000)
    assert page.problems == []
    still = visit(script=LISTEN, reduced_motion="reduce")
    still.wait_for_function("window.handed.uN && window.handed.uN[0] === 87", timeout=10_000)
    assert still.text_content('[data-m="n3"]') == "87"


def test_past_the_record_the_chart_is_twelve_hundred_times_closer(visit):
    """Seen twelve hundred times smaller, the whole island would fill about 80% of the window's height."""
    page = visit(script=LISTEN)
    page.evaluate("scrollTo(0, document.body.scrollHeight)")
    page.wait_for_function("window.handed.uN[0] > 259.99", timeout=10_000)
    page.wait_for_timeout(600)
    real = np.arange(-2.2, 0.6, 0.001)
    land = real[smooth_level(real + 0j, 93) > 87]
    window = page.evaluate("window.handed.uUpp[0] * innerHeight")
    assert 0.75 < np.ptp(land) / (1200 * window) < 0.87


# --- what a visitor downloads, and what is there without the chart -----------

def test_the_still_is_left_alone_where_the_chart_draws(visit, site):
    page = visit()
    page.wait_for_timeout(500)
    here = {url.removeprefix(site) for url in page.asked if url.startswith(site)}
    assert here - {"favicon.ico"} == {"", "css/styles.css", "js/site.js"}
    assert {url.split("/")[2] for url in page.asked if not url.startswith(site)} <= {
        "fonts.googleapis.com", "fonts.gstatic.com"}


@pytest.mark.parametrize("how", [
    {"script": NO_GRAPHICS}, {"without": "js/site.js"}, {"java_script_enabled": False},
], ids=["no graphics", "the script does not arrive", "no JavaScript"])
def test_without_the_chart_a_wide_screen_gets_the_still(visit, how):
    page = visit(**how)
    page.wait_for_timeout(500)
    assert page.is_visible(".still img") and page.is_visible(".how-still")
    assert not page.is_visible(".how-live") and not page.is_visible(".plate")
    assert any("img/island" in url for url in page.asked)


def test_a_phone_without_javascript_does_not_download_the_still(visit):
    """It has no room for it. Without JavaScript a browser also ignores loading="lazy"."""
    page = visit(width=390, java_script_enabled=False)
    page.wait_for_timeout(500)
    assert not page.is_visible(".still")
    assert not any("img/island" in url for url in page.asked)


@pytest.mark.parametrize("width, height", [(1280, 900), (390, 844)])
def test_with_less_motion_the_outline_returns_after_a_third_of_the_first_screen(visit, width, height):
    """DESIGN.md says so."""
    page = visit(width=width, height=height, script=LISTEN, reduced_motion="reduce")
    page.wait_for_function("window.handed.uN && window.handed.uN[0] === 87", timeout=10_000)
    page.evaluate("document.documentElement.style.scrollBehavior = 'auto'")
    for share, iterations in ((0.25, 87), (0.4, 1)):
        page.evaluate("y => scrollTo(0, y)", round(height * share))
        page.wait_for_timeout(600)
        assert page.evaluate("window.handed.uN") == [iterations]


# --- the text ---------------------------------------------------------------

@pytest.mark.parametrize("width", [320, 390, 992, 1280])
@pytest.mark.parametrize("size", ["100%", "200%"])
def test_nothing_sticks_out_sideways(visit, width, size):
    """Also with the text twice as large, which is what a visitor with weak eyes sets."""
    page = visit(width=width)
    page.add_style_tag(content=f"html {{ font-size: {size} !important }}")
    page.wait_for_timeout(200)
    assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") == 0


@pytest.mark.parametrize("width", [992, 1280, 1920])
def test_the_block_below_does_not_cover_the_first_sentence(visit, width):
    """That block clears a soft patch of the chart around itself, and the patch reaches up to the sentence."""
    page = visit(width=width)
    page.add_style_tag(content=".sea { visibility: hidden !important }")
    left, top, right, bottom = map(round, page.evaluate(
        "(r => [r.left, r.top, r.right, r.bottom])(document.querySelector('.lede').getBoundingClientRect())"))
    with_patch = picture(page)[top:bottom, left:right]
    page.add_style_tag(content=".hero-note { background: none !important; box-shadow: none !important }")
    assert abs(with_patch - picture(page)[top:bottom, left:right]).max() <= 1


# Every line of text with its place and the contrast of its colour with white paper.
LINES = """() => {
  const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), known = {};
  const light = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const contrast = colour => known[colour] ??= (() => {
    ink.fillStyle = '#fff'; ink.fillRect(0, 0, 1, 1); ink.fillStyle = colour; ink.fillRect(0, 0, 1, 1);
    const [r, g, b] = ink.getImageData(0, 0, 1, 1).data;
    return 1.05 / (0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b) + 0.05);
  })();
  const found = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode, element = text.parentElement;
    if (!text.data.trim() || !element.checkVisibility() || element.closest('script, style')) continue;
    const part = document.createRange();
    part.selectNodeContents(text);
    for (const r of part.getClientRects())
      if (r.width > 1) found.push({ words: text.data.trim().slice(0, 40), contrast: contrast(getComputedStyle(element).color),
                                    left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }
  return found.sort((a, b) => a.top - b.top);
}"""


def test_on_paper_nothing_is_marked_and_no_heading_stands_alone(visit):
    page = visit()
    read_to(page, '[data-pass="2"] [data-node]')
    page.emulate_media(media="print")
    marked, others = (page.evaluate("""rows => [...document.querySelectorAll(rows)].flatMap(row => [...row.children])
        .map(cell => { const s = getComputedStyle(cell); return s.color + ' ' + s.fontWeight; })""", rows)
                      for rows in ("[data-row].here", "[data-row]:not(.here)"))
    assert marked and set(marked) <= set(others), "the row one has scrolled to looks like all the others"
    assert page.evaluate("""[...document.querySelectorAll('main h2, main h3, main h4, main h5')]
        .filter(h => getComputedStyle(h).breakAfter !== 'avoid').length""") == 0


def test_on_paper_it_is_a_document(visit):
    """Dark ink, no gaps where the chart had the screen, and no line printed over another."""
    inch = 96
    page = visit(width=int(7.1 * inch), color_scheme="dark")      # a Letter page less its margins
    page.emulate_media(media="print", color_scheme="dark")
    for gone in (".sea", ".plate", ".stage", ".how", ".still"):
        assert not any(element.is_visible() for element in page.query_selector_all(gone)), gone

    lines = page.evaluate(LINES)
    assert len(lines) > 150
    assert [x["words"] for x in lines if x["contrast"] < 4.5] == []
    below = lines[0]["bottom"]
    for line in lines:
        assert line["top"] - below < inch, f"a gap above {line['words']!r}"
        below = max(below, line["bottom"])
    for i, a in enumerate(lines):
        for b in lines[i + 1:]:
            if b["top"] >= a["bottom"]:
                break
            beside = a["right"] <= b["left"] + 1 or b["right"] <= a["left"] + 1
            assert beside or a["bottom"] - b["top"] <= 1, f"{b['words']!r} is printed over {a['words']!r}"

    # Chrome can break a grid between two pages in the middle of a row, and print the next row over it.
    grids = page.evaluate("""[...document.querySelectorAll('main *')]
        .filter(e => getComputedStyle(e).display === 'grid').map(e => e.tagName + '.' + e.className)""")
    assert set(grids) <= {"DIV.hero", "DIV.hero-note k", "HEADER.pass-head k"}
    assert len(re.findall(rb"/Type\s*/Page\b", page.pdf(format="Letter", margin=dict.fromkeys(
        ("top", "right", "bottom", "left"), "0.7in")))) <= 10
