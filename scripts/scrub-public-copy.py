#!/usr/bin/env python3
"""Strip timezone, storage, and process wording from public HTML/JSON copy."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"

DATE_TZ = re.compile(
    r"(?P<date>\d{1,2} [A-Za-z]{3,9} \d{4}),\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s*Asia/Taipei)?"
)
ISO_TZ = re.compile(
    r"(?P<date>\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})"
)
TZ_SPAN = re.compile(r"(<div class=\"mast-top\">\s*<span>.*?</span>\s*)<span>Asia/Taipei</span>", re.S)
FOOTER_LEDGER = re.compile(r"(\s*·\s*)?hearts write to ledger\.json")
LOCAL_FOOTER = re.compile(r"Local ledger edition\s*·\s*")
TEST_EDITION = "Mid-week test edition"
TEST_TOPIC = "Design craft mid-week test"
TEST_KICKER = "Design craft · Weekly · Mid-week test"
TAUGHT_H2 = "What your hearts taught me"

TAUGHT_SWAPS = {
    "You hearted playable craft you can hover, peel, scroll, or pop (W1, W11–W14, G11, G13, M13) and skipped tip threads and skill dumps (W3, W6–W9, W19).":
        "Playable craft you can hover, peel, scroll, or pop (W1, W11–W14, G11, G13, M13). Tip threads and skill dumps stayed out (W3, W6–W9, W19).",
    "Web and front-end is the center of gravity — 8 of 15 hearts. Native only landed when it felt tactile or material (M13 bubble wrap, M14 glass menu).":
        "Web and front-end is the center of gravity — 8 of 15 hearts. Native work is here when it feels tactile or material (M13 bubble wrap, M14 glass menu).",
    "You un-hearted G18, the fiber-cloth paper-to-stream. A making-of without a compact thing to play with is not enough, so this edition prefers live, pullable pieces and only one tools follow-up (the UI SDK you already hearted as W16).":
        "This edition prefers live, pullable pieces. A making-of without something compact to play with isn’t enough. One tools follow-up is here: the UI SDK already in the collection as W16.",
    "Web is still the center of gravity, and you will follow a tactile idea into a drop-in component (img-auto-parallax) or a WebGPU toy.":
        "Web is still the center of gravity, including tactile ideas that become a drop-in component (img-auto-parallax) or a WebGPU toy.",
    "This morning’s G2 heart — akella’s compact Escher Sky and Water loop — softens the old “skip viral spectacle” rule: a short organic tessellation can land even when the numbers are huge.":
        "A later heart on G2 — akella’s compact Escher Sky and Water loop — shows a short organic tessellation can land even when the numbers are huge.",
}

# apostrophe variants
TAUGHT_SWAPS_EXTRA = {}


def scrub_text(text: str) -> str:
    text = DATE_TZ.sub(r"\g<date>", text)
    text = ISO_TZ.sub(r"\g<date>", text)
    text = TZ_SPAN.sub(r"\1", text)
    text = text.replace("<span>Asia/Taipei</span>", "")
    text = FOOTER_LEDGER.sub("", text)
    text = LOCAL_FOOTER.sub("", text)
    text = text.replace("Local ledger edition", "Design Craft Collection")
    text = text.replace(" The mobile seeds were quiet.", "")
    text = text.replace(", to prove the pipeline end to end.", ".")
    text = text.replace(TEST_KICKER, "Mid-week")
    text = text.replace(TEST_EDITION, "Mid-week edition")
    text = text.replace(TEST_TOPIC, "Design craft mid-week")
    text = text.replace(TAUGHT_H2, "From the hearts")
    for old, new in TAUGHT_SWAPS.items():
        text = text.replace(old, new)
    text = re.sub(r" · </footer>", "</footer>", text)
    text = re.sub(r"<footer>\s*·\s*", "<footer>", text)
    text = re.sub(r" \(Asia/Taipei\)", "", text)
    text = text.replace("Asia/Taipei", "")
    return text



ASSET_VERSION = 63  # keep in step with dd_partials.ASSET_VERSION and src/worker.js

ASSETS = (
    ("theme.css", f'<link rel="stylesheet" href="/theme.css?v={ASSET_VERSION}">'),
    ("glass.js", f'<script src="/glass.js?v={ASSET_VERSION}" defer></script>'),
    ("liquid.js", f'<script src="/liquid.js?v={ASSET_VERSION}" defer></script>'),
    ("owner-key.js", f'<script src="/owner-key.js?v={ASSET_VERSION}"></script>'),
)


# Report and weekly pages also load the shared report behavior script.
REPORT_ASSET = ("report.js", f'<script src="/report.js?v={ASSET_VERSION}" defer></script>')
REPORT_SPECULATION = ("speculationrules", '<script type="speculationrules">{"prerender":[{"urls":["/"],"eagerness":"eager"}],"prefetch":[{"urls":["/"],"eagerness":"eager"}]}</script>')


def ensure_assets(text: str, is_report: bool = False) -> str:
    # The animated background was removed; drop leftover tags from older pages.
    text = re.sub(r'[ \t]*<script\b[^>]*\bsrc=["\x27]/halftone\.js(?:\?[^"\x27]*)?["\x27][^>]*>\s*<\/script>\n?', '', text)
    text = re.sub(r'[ \t]*<canvas\b[^>]*\bid=["\x27]dd-halftone["\x27][^>]*>\s*</canvas>\n?', '', text)
    # bring existing asset tags to the current cache-bust version
    text = re.sub(
        r"(/(?:theme\.css|report\.js|glass\.js|liquid\.js|owner-key\.js|review\.js|swipe\.js|link-previews\.json))\?v=\d+",
        lambda m: f"{m.group(1)}?v={ASSET_VERSION}",
        text,
    )
    wanted = ASSETS + ((REPORT_ASSET, REPORT_SPECULATION) if is_report else ())
    missing = [tag for token, tag in wanted if token not in text]
    if not missing:
        return text
    block = "\n  ".join(missing)
    if "</head>" in text:
        return text.replace("</head>", "  " + block + "\n</head>", 1)
    if "<head>" in text:
        return text.replace("<head>", "<head>\n  " + block, 1)
    return text



REVIEW_TAB_SNIPPET = (
    '        <a class="tab tab-review" href="/#review" data-tab="review">\n'
    '          <svg class="tab-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">'
    '<rect x="7.5" y="3.5" width="12" height="15" rx="3" transform="rotate(8 13.5 11)"/>'
    '<rect x="4" y="5.5" width="12" height="15" rx="3"/></svg>\n'
    '          <span class="tab-label">Review</span>\n'
    '        </a>'
)


REPORT_BADGE_HYDRATE = '  <script>try{var t=JSON.parse(localStorage.getItem("dd-tabs")||"null");if(t&&t.badge){var b=document.querySelector(\'[data-tab-badge="reports"]\');if(b)b.hidden=false;}}catch(e){}</script>'

def ensure_badge_hydrate(text: str, is_report: bool) -> str:
    if not is_report or 'querySelector(\'[data-tab-badge="reports"]\')' in text:
        return text
    return text.replace('  </header>\n  <div class="wrap">', '  </header>\n' + REPORT_BADGE_HYDRATE + '\n  <div class="wrap">', 1)

def ensure_review_tab(text: str) -> str:
    if 'data-tab="review"' in text:
        return text.replace('<a class="tab tab-review" href="/review" data-tab="review">', '<a class="tab tab-review" href="/#review" data-tab="review">')
    # Report pages: nav.tabs with <a class="tab" ... data-tab="liked">...</a>
    m = re.search(r'(<a\s+class="tab"[^>]*data-tab="liked"[^>]*>.*?</a>)', text, re.S)
    if m:
        return text[:m.end(1)] + "\n" + REVIEW_TAB_SNIPPET + text[m.end(1):]
    return text


def scrub_html_file(path: Path) -> bool:
    raw = path.read_text(encoding="utf-8")
    is_report = path.name not in ("index.html", "review.html")
    next_ = ensure_badge_hydrate(ensure_review_tab(ensure_assets(scrub_text(raw), is_report=is_report)), is_report)
    # index.html specific chrome
    if path.name == "index.html":
        next_ = re.sub(
            r'<p class="local-note">Heart what you love\. Likes save instantly to the local ledger on this machine\.</p>\s*',
            "",
            next_,
        )
        next_ = next_.replace("<footer>Local ledger edition · hearts write to ledger.json</footer>", "<footer></footer>")
        # optimistic like timestamp: keep date only
        next_ = re.sub(
            r"piece\.liked_at \|\| new Date\(\)\.toISOString\(\)(?!\.slice)",
            "piece.liked_at || new Date().toISOString().slice(0, 10)",
            next_,
        )
    # report masthead: if we removed the tz span and left only one span, add edition date if missing
    if is_report:
        next_ = tidy_report_masthead(path, next_)
        next_ = tidy_report_footer(next_)
    if next_ != raw:
        path.write_text(next_, encoding="utf-8")
        return True
    return False


def tidy_report_masthead(path: Path, text: str) -> str:
    # Put a plain edition date in the empty second mast slot when we removed the timezone.
    m = re.search(r'<div class="mast-top">\s*<span>(.*?)</span>\s*(?:<span>(.*?)</span>)?\s*</div>', text, re.S)
    if not m:
        return text
    second = (m.group(2) or "").strip()
    if second:
        return text
    # derive a display date from the page
    date = None
    fm = re.search(r'<footer>(.*?)</footer>', text, re.S)
    if fm:
        dm = re.search(r"(\d{4}-\d{2}-\d{2}|\d{1,2} [A-Za-z]{3,9} \d{4})", fm.group(1))
        if dm:
            date = dm.group(1)
    if not date:
        stem = path.stem  # 2026-12-03 or 2026-12-02-tactile-web
        dm = re.match(r"(\d{4}-\d{2}-\d{2})", stem)
        if dm:
            date = pretty_iso(dm.group(1))
    if not date:
        return text
    return text[:m.start(0)] + f'<div class="mast-top">\n        <span>{m.group(1)}</span>\n        <span>{date}</span>\n      </div>' + text[m.end(0):]


def pretty_iso(value: str) -> str:
    y, m, d = value.split("-")
    months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
    return f"{int(d)} {months[int(m)-1]} {y}"


def tidy_report_footer(text: str) -> str:
    def fix(m):
        inner = re.sub(r"\s+", " ", m.group(1)).strip(" ·")
        return f"<footer>{inner}</footer>"
    return re.sub(r"<footer>(.*?)</footer>", fix, text, flags=re.S)


def scrub_json(path: Path) -> bool:
    raw = path.read_text(encoding="utf-8")
    data = json.loads(raw)
    def walk(node):
        if isinstance(node, str):
            return scrub_text(node)
        if isinstance(node, list):
            return [walk(x) for x in node]
        if isinstance(node, dict):
            return {k: walk(v) for k, v in node.items()}
        return node
    next_ = walk(data)
    out = json.dumps(next_, indent=2, ensure_ascii=False) + "\n"
    if out != raw:
        path.write_text(out, encoding="utf-8")
        return True
    return False


def main() -> int:
    changed = []
    for path in sorted(PUBLIC.rglob("*")):
        if not path.is_file():
            continue
        if path.suffix.lower() in {".html", ".htm"}:
            if scrub_html_file(path):
                changed.append(path)
        elif path.suffix.lower() == ".json" and path.name == "index.json":
            if scrub_json(path):
                changed.append(path)
    for path in changed:
        print(f"scrubbed {path.relative_to(ROOT)}")
    if not changed:
        print("public copy already clean")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
