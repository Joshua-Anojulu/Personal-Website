#!/usr/bin/env python3
"""Static checks for the page. Standard library only, no network.

Run from the repository root:  python3 tests/check_site.py

Fails (exit 1) on: duplicate ids, in-page links that point nowhere, local files that are
referenced but missing, images without alt text, new-tab links without rel="noopener", and
a script under js/ that does not parse (needs `node`).
"""
from __future__ import annotations

import re
import subprocess
import sys
import tempfile
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "index.html"


class Collector(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: list[str] = []
        self.refs: list[tuple[str, str, int]] = []      # (tag, url, line)
        self.problems: list[str] = []
        self.lang = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        line = self.getpos()[0]
        if tag == "html":
            self.lang = a.get("lang")
        if a.get("id"):
            self.ids.append(a["id"])
        for key in ("href", "src"):
            if a.get(key):
                self.refs.append((tag, a[key], line))
        if tag == "img" and "alt" not in a:
            self.problems.append(f"line {line}: <img> without alt")
        if tag == "a" and a.get("target") == "_blank" and "noopener" not in (a.get("rel") or ""):
            self.problems.append(f"line {line}: target=_blank without rel=noopener ({a.get('href')})")


IS_MODULE = re.compile(r"^\s*(import|export)\b", re.M)


def syntax_error(f: Path) -> str | None:
    """Return node's complaint, or None if the file parses.

    `node --check file.js` exits 0 for a file that uses import/export and also contains a
    syntax error, so a file with module syntax is checked through a temporary .mjs copy.
    """
    text = f.read_text(encoding="utf-8")
    if f.suffix == ".mjs" or IS_MODULE.search(text):
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / (f.stem + ".mjs")
            copy.write_text(text, encoding="utf-8")
            r = subprocess.run(["node", "--check", str(copy)], capture_output=True, text=True)
    else:
        r = subprocess.run(["node", "--check", str(f)], capture_output=True, text=True)
    if r.returncode == 0:
        return None
    lines = [ln for ln in r.stderr.strip().splitlines() if "Error" in ln]
    return lines[0] if lines else "syntax error"


def main() -> int:
    c = Collector()
    c.feed(PAGE.read_text(encoding="utf-8"))
    problems = list(c.problems)

    if not c.lang:
        problems.append("<html> has no lang attribute")
    for ident, n in Counter(c.ids).items():
        if n > 1:
            problems.append(f"id '{ident}' appears {n} times")

    ids = set(c.ids)
    external = 0
    for tag, url, line in c.refs:
        parts = urlsplit(url)
        if parts.scheme in ("http", "https"):
            external += 1
        elif parts.scheme in ("mailto", "tel", "data"):
            continue
        elif url.startswith("#"):
            if len(url) > 1 and url[1:] not in ids:
                problems.append(f"line {line}: link to {url} but no element has that id")
        elif parts.scheme == "" and parts.path:
            if not (ROOT / parts.path).exists():
                problems.append(f"line {line}: <{tag}> points at {parts.path}, which does not exist")

    scripts = sorted((ROOT / "js").glob("*.js"))
    for script in scripts:
        err = syntax_error(script)
        if err:
            problems.append(f"js/{script.name}: does not parse ({err})")

    print(f"{len(c.ids)} ids, {len(c.refs)} references ({external} external, not checked here), {len(scripts)} script(s)")
    for p in problems:
        print("PROBLEM:", p)
    print("static checks:", "FAILED" if problems else "passed")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
