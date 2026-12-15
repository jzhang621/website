#!/usr/bin/env python3
"""Visual linear algebra glossary: tools for the pages in public/glossary-547397ce/raw.

The raw pages are the masters. Every editable block of text carries a stable
data-ek="..." key. Edits made in the on-site editor are stored per key, never
as whole pages, so layout changes to the masters and text edits never collide.

  python3 scripts/glossary/glossary.py import SRC_DIR       one-time import of artifact pages
  python3 scripts/glossary/glossary.py bake EDITS.json OUT  write artifact copies with edits applied
  python3 scripts/glossary/glossary.py keys                 list every edit key per page
"""
import html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SLUG = "glossary-547397ce"
RAW = os.path.join(ROOT, "public", SLUG, "raw")

# page id -> claude.ai artifact URL
PAGES = {
    "index": "https://claude.ai/artifact/MzVBkFuGuWUwQXt2xsP4va",
    "rank-1-matrices": "https://claude.ai/artifact/FXkqoh2murxAsjxFgWWJya",
    "dot-product": "https://claude.ai/artifact/NpFQiwxZ61abpZGvCaBgrZ",
    "transpose": "https://claude.ai/artifact/4rj3KamaQ8W3xGcpSLyjd1",
    "matrix": "https://claude.ai/artifact/XhJT1FZzb1E6tXEY9ydQor",
    "change-of-basis": "https://claude.ai/artifact/UDQGsD7EtP3LpRFippGdNE",
    "invertibility": "https://claude.ai/artifact/41nirADHoq9WxT5yF294ST",
    "cross-product": "https://claude.ai/artifact/ErJxNdiGEFGCXEEoLk7Hqa",
}
SITE = {p: (f"/{SLUG}" if p == "index" else f"/{SLUG}/{p}") for p in PAGES}

HEAD_TAGS = '<meta name="robots" content="noindex"><meta name="glossary-page" content="{page}">'
LOADER = f'<script src="/{SLUG}/loader.js" defer></script>'


def tag_keys(s, page):
    """Give every editable text block a data-ek key (idempotent)."""
    if "data-ek=" in s:
        return s
    s = re.sub(r"<h1(?=[\s>])", '<h1 data-ek="title"', s, count=1)
    # tab labels
    s = re.sub(r'(<nav class="tabs">.*?</nav>)',
               lambda m: re.sub(r'<a href="#([\w-]+)"', r'<a href="#\1" data-ek="tab-\1"', m.group(1)), s, count=1, flags=re.S)
    if page == "index":
        n = [0]
        def li(m):
            n[0] += 1
            return m.group(0).replace("<a ", f'<a data-ek="item{n[0]}-name" ', 1).replace("<p>", f'<p data-ek="item{n[0]}-note">', 1)
        return re.sub(r"<li>.*?</li>", li, s, flags=re.S)

    def section(m):
        sid, body = m.group(1), m.group(2)
        n = [0]
        def p(mm):
            n[0] += 1
            return mm.group(1) + f' data-ek="{sid}-{n[0]}"'
        body = re.sub(r'(<p class="(?:def|desc|next)[^"]*")', p, body)
        body = re.sub(r'(<span class="exlabel")', lambda mm: mm.group(1) + f' data-ek="{sid}-exlabel"', body, count=1)
        whole = m.group(0)
        return whole[:len(whole) - len(m.group(2))] + body
    return re.sub(r'<section id="([\w-]+)"[^>]*>(.*?)(?=<section |</main>)', section, s, flags=re.S)


def to_site(s, page):
    for p, url in PAGES.items():
        s = s.replace(f'href="{url}"', f'href="{SITE[p]}"')
    s = s.replace("<head>", "<head>" + HEAD_TAGS.format(page=page), 1)
    s = s.replace("</body>", LOADER + "\n</body>", 1)
    return s


def to_artifact(s):
    for p, url in PAGES.items():
        s = s.replace(f'href="{SITE[p]}"', f'href="{url}"')
    s = s.replace(LOADER + "\n", "").replace(LOADER, "")
    s = re.sub(r'<meta name="glossary-page"[^>]*>', "", s)
    return s


def apply_edits(s, edits):
    """Replace the inner HTML of each data-ek element with its saved edit."""
    def rep(m):
        tag, attrs, key = m.group(1), m.group(2), m.group(3)
        return f"<{tag}{attrs}>{edits[key]}</{tag}>" if key in edits else m.group(0)
    return re.sub(r'<(\w+)((?:\s[^>]*?)?\sdata-ek="([^"]+)"[^>]*)>.*?</\1>', rep, s, flags=re.S)


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "import":
        src = sys.argv[2]
        files = {"index": "glossary/index.html", "rank-1-matrices": "index.html", "dot-product": "dot/index.html",
                 "transpose": "tr/index.html", "matrix": "mx/index.html", "change-of-basis": "cb/index.html"}
        os.makedirs(RAW, exist_ok=True)
        for page, f in files.items():
            s = open(os.path.join(src, f), encoding="utf-8").read()
            s = to_site(tag_keys(s, page), page)
            open(os.path.join(RAW, page + ".html"), "w", encoding="utf-8").write(s)
            print(page, len(re.findall(r"data-ek=", s)), "keys")
    elif cmd == "bake":
        edits = json.load(open(sys.argv[2], encoding="utf-8")) if os.path.exists(sys.argv[2]) else {}
        out = sys.argv[3]
        os.makedirs(out, exist_ok=True)
        for page in PAGES:
            s = open(os.path.join(RAW, page + ".html"), encoding="utf-8").read()
            s = to_artifact(apply_edits(s, edits.get(page, {})))
            open(os.path.join(out, page + ".html"), "w", encoding="utf-8").write(s)
            print(page, len(edits.get(page, {})), "edits")
    elif cmd == "keys":
        for page in PAGES:
            s = open(os.path.join(RAW, page + ".html"), encoding="utf-8").read()
            print(page, re.findall(r'data-ek="([^"]+)"', s))
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
