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



ASSET_VERSION = 76  # keep in step with dd_partials.ASSET_VERSION and src/worker.js

CRIT_CSS_PATH = PUBLIC / "critical.css"
THUMBS_DIR = PUBLIC / "reports" / "media" / "thumbs"

OWNER_BOOT_SNIPPET = '<script>try{var k=localStorage.getItem("design-digest-owner-key")||"",c=sessionStorage.getItem("dd-owner-known")==="1";document.documentElement.classList.toggle("dd-no-owner",!(k||c))}catch(e){document.documentElement.classList.add("dd-no-owner")}</script>'

ASSETS = (
    ("theme.min.css", f'<link rel="preload" as="style" href="/theme.min.css?v={ASSET_VERSION}" onload=\'this.onload=null;this.rel=\"stylesheet\"\'>'),
    ("glass.min.js", f'<script src="/glass.min.js?v={ASSET_VERSION}" defer></script>'),
    ("liquid.min.js", f'<script src="/liquid.min.js?v={ASSET_VERSION}" defer></script>'),
    ("owner-key.min.js", f'<script src="/owner-key.min.js?v={ASSET_VERSION}" defer></script>'),
)

# Report and weekly pages also load the shared report behavior script.
REPORT_ASSET = ("report.min.js", f'<script src="/report.min.js?v={ASSET_VERSION}" defer></script>')
REPORT_SPECULATION = ("speculationrules", '<script type="speculationrules">{"prerender":[{"urls":["/"],"eagerness":"eager"}],"prefetch":[{"urls":["/"],"eagerness":"eager"}]}</script>')


def _critical_style_block() -> str:
    crit = CRIT_CSS_PATH.read_text(encoding="utf-8").strip() if CRIT_CSS_PATH.exists() else ""
    return (
        '  <link rel="preload" as="font" type="font/woff2" href="/fonts/geist-latin.woff2" crossorigin>\n'
        f'  <style id="dd-crit">{crit}html.dd-no-owner button.heart,html.dd-no-owner .heart-label{{display:none!important}}</style>\n'
    )


def ensure_assets(text: str, is_report: bool = False) -> str:
    # Drop leftover halftone tags from older pages.
    text = re.sub(r'[ \t]*<script\b[^>]*\bsrc=["\x27]/halftone\.js(?:\?[^"\x27]*)?["\x27][^>]*>\s*<\/script>\n?', '', text)
    text = re.sub(r'[ \t]*<canvas\b[^>]*\bid=["\x27]dd-halftone["\x27][^>]*>\s*</canvas>\n?', '', text)

    # Remove external Google Fonts preconnect & render-blocking stylesheet (self-hosted woff2 now in dd-crit)
    text = re.sub(r'[ \t]*<link[^>]+fonts\.googleapis\.com[^>]*>\n?', '', text)
    text = re.sub(r'[ \t]*<link[^>]+fonts\.gstatic\.com[^>]*>\n?', '', text)

    # Upgrade legacy blocking theme.css to async theme.min.css + inline critical CSS
    if 'id="dd-crit"' not in text:
        crit_block = _critical_style_block()
        m_theme = re.search(r'[ \t]*<link\s+rel="stylesheet"\s+href="/theme(?:\.min)?\.css(?:\?v=\d+)?">\n?', text)
        if m_theme:
            repl = (
                crit_block
                + f'  <link rel="preload" as="style" href="/theme.min.css?v={ASSET_VERSION}" onload=\'this.onload=null;this.rel=\"stylesheet\"\'>\n'
            )
            text = text[:m_theme.start()] + repl + text[m_theme.end():]
        elif "</head>" in text:
            text = text.replace("</head>", crit_block + "</head>", 1)
    else:
        # Refresh inline dd-crit contents in case critical.css was updated
        crit = CRIT_CSS_PATH.read_text(encoding="utf-8").strip() if CRIT_CSS_PATH.exists() else ""
        if crit:
            text = re.sub(
                r'<style id="dd-crit">[\s\S]*?</style>',
                f'<style id="dd-crit">{crit}html.dd-no-owner button.heart,html.dd-no-owner .heart-label{{display:none!important}}</style>',
                text,
                count=1,
            )

    # Upgrade blocking owner-key.js to inline bootstrap + deferred owner-key.min.js
    text = re.sub(
        r'<script src="/owner-key\.js(?:\?v=\d+)?"></script>',
        OWNER_BOOT_SNIPPET + '\n  ' + f'<script src="/owner-key.min.js?v={ASSET_VERSION}" defer></script>',
        text,
    )

    # Upgrade unminified JS/CSS references to .min.* with current ASSET_VERSION
    text = re.sub(
        r"/(theme|report|glass|liquid|owner-key|review|swipe|feedback)(?:\.min)?\.(css|js)(?:\?v=\d+)?",
        lambda m: f"/{m.group(1)}.min.{m.group(2)}?v={ASSET_VERSION}",
        text,
    )
    text = re.sub(
        r"/link-previews\.json\?v=\d+",
        f"/link-previews.json?v={ASSET_VERSION}",
        text,
    )

    # Rewrite .lp-thumb animated WebPs to static 160px thumbnails when available
    if is_report and THUMBS_DIR.exists():
        def _swap_thumb(m):
            prefix, fname, suffix = m.group(1), m.group(2), m.group(3)
            if (THUMBS_DIR / fname).exists():
                return f'{prefix}/reports/media/thumbs/{fname}{suffix}'
            return m.group(0)
        text = re.sub(
            r'(<img\s+class="lp-thumb"[^>]*\bsrc=")/reports/media/([^/"]+\.webp)(")',
            _swap_thumb,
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
    if path.parent.name in {"reports", "weekly"}:
        next_ = upgrade_darkroom_report(next_, path.stem)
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
    if isinstance(next_, list) and path.parent.name == "reports":
        for ed in next_:
            if not isinstance(ed, dict) or not ed.get("file"):
                continue
            rpath = path.parent / ed["file"]
            if not rpath.is_file():
                continue
            rhtml = rpath.read_text(encoding="utf-8")
            thumbs = []
            for code, body in re.findall(r'<article[^>]+data-code="([^"]+)"[^>]*>(.*?)</article>', rhtml, re.S):
                im = re.search(r'<img[^>]+src="([^"]+)"', body)
                if not im:
                    continue
                src = im.group(1)
                if src.startswith("/reports/media/") and "/thumbs/" not in src:
                    fname = src.rsplit("/", 1)[-1]
                    if (THUMBS_DIR / fname).exists():
                        src = f"/reports/media/thumbs/{fname}"
                thumbs.append({"code": code, "src": src})
                if len(thumbs) >= 10:
                    break
            if thumbs:
                ed["thumbs"] = thumbs
    out = json.dumps(next_, indent=2, ensure_ascii=False) + "\n"
    if out != raw:
        path.write_text(out, encoding="utf-8")
        return True
    return False



DARKROOM_REPORT_TOPBAR = (
    '  <header class="topbar">\n'
    '    <div class="topbar-inner">\n'
    '      <nav class="tabs" aria-label="Sections" data-liquid-group="aria-current">\n'
    '        <a class="tab" href="/#wall" data-tab="wall">\n'
    '          <svg class="tab-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><rect x="4" y="4" width="16" height="16" rx="2.5"/><rect x="7.5" y="7.5" width="9" height="9" rx="1"/></svg>\n'
    '          <span class="tab-label">Wall</span>\n'
    '        </a>\n'
    '        <a class="tab" href="/#reports" data-tab="reports" aria-current="page">\n'
    '          <svg class="tab-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><rect x="4" y="4" width="6.8" height="6.8" rx="1.8"/><rect x="13.2" y="4" width="6.8" height="6.8" rx="1.8"/><rect x="4" y="13.2" width="6.8" height="6.8" rx="1.8"/><rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.8"/></svg>\n'
    '          <span class="tab-label">Sheets</span>\n'
    '          <span class="tab-badge" data-tab-badge="reports" hidden>New</span>\n'
    '        </a>\n'
    '        <a class="tab" href="/#library" data-tab="library">\n'
    '          <svg class="tab-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><rect x="4" y="5" width="16" height="5" rx="1.5"/><path d="M5.5 10v8.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V10"/><path d="M9.5 14h5"/></svg>\n'
    '          <span class="tab-label">Archive</span>\n'
    '        </a>\n'
    '        <a class="tab tab-review" href="/#review" data-tab="review">\n'
    '          <svg class="tab-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5"/><path d="M15.8 15.8L20 20"/><circle cx="11" cy="11" r="2.2"/></svg>\n'
    '          <span class="tab-label">Light table</span>\n'
    '        </a>\n'
    '      </nav>\n'
    '    </div>\n'
    '  </header>'
)


GREASE_PATHS = [
    "M24,10 C56,2 106,6 116,28 C123,49 107,84 68,90 C28,95 6,79 5,48 C4,21 20,7 52,8 C66,8 78,11 86,15",
    "M18,14 C48,3 102,4 114,24 C124,44 110,82 72,91 C34,98 8,82 6,52 C4,24 22,9 58,9 C74,9 84,13 90,16",
    "M28,11 C62,3 108,8 117,31 C122,52 104,86 64,91 C26,95 7,77 6,46 C5,20 24,8 56,9 C70,10 82,13 88,16",
]


def _build_cut_film_sheet(arts, roll_label):
    import html as _h
    NL = chr(10)
    strips = []
    for start in range(0, len(arts), 5):
        grp = arts[start:start + 5]
        s_idx, e_idx = start + 1, start + len(grp)
        cells = []
        for offset, (code, title, src, w, h) in enumerate(grp):
            idx = start + offset + 1
            gp = GREASE_PATHS[idx % len(GREASE_PATHS)]
            grease_svg = (
                '<svg class="cs-grease-svg" viewBox="0 0 124 98" preserveAspectRatio="none" aria-hidden="true">'
                f'<path vector-effect="non-scaling-stroke" pathLength="100" d="{gp}"/>'
                '</svg>'
            )
            thumb = (
                f'<span class="cs-thumb-wrap"><img src="{src}" width="{w}" height="{h}" alt="" loading="lazy" decoding="async"><span class="cs-adopt-pin" aria-hidden="true"></span></span>'
                if src else '<span class="cs-thumb-wrap"><span class="cs-adopt-pin" aria-hidden="true"></span></span>'
            )
            cells.append(
                f'            <a class="cs-cell" href="#{_h.escape(code.lower(), True)}" data-cs-code="{_h.escape(code, True)}">'
                f'{thumb}<span class="cs-cap"><span class="cs-cap-top"><span class="cs-num">{idx:02d} ▸</span>'
                f'<span class="cs-code">{_h.escape(code, True)}</span></span>'
                f'<span class="cs-title">{_h.escape(title, True)}</span></span>{grease_svg}</a>'
            )
        strips.append(NL.join([
            '        <div class="cs-strip-row">',
            '          <div class="film-rail" aria-hidden="true"><div class="film-rail-track"></div></div>',
            f'          <div class="film-edge-print"><span><span class="film-stock">DD 400</span> · {roll_label}</span><span>{s_idx:02d} ▸ {e_idx:02d}</span></div>',
            '          <div class="cs-strip-frames">',
            NL.join(cells),
            '          </div>',
            '          <div class="film-rail" aria-hidden="true"><div class="film-rail-track"></div></div>',
            '        </div>',
        ]))
    return NL + NL.join([
        '    <section class="cs-sheet" aria-label="Contact sheet">',
        f'      <div class="cs-head"><span>Contact sheet · 35mm strips</span><span>{roll_label} · {len(arts)} frames</span></div>',
        '      <div class="cs-strips">',
        NL.join(strips),
        '      </div>',
        '    </section>',
    ])

def upgrade_darkroom_report(text: str, stem: str) -> str:
    """Idempotently upgrade report HTML pages to the Darkroom v73 35mm Film Strip Contact Sheet layout."""
    text = re.sub(r'  <header class="topbar">.*?</header>', DARKROOM_REPORT_TOPBAR, text, count=1, flags=re.S)
    text = text.replace("Implementation guide (.md)", "Development recipe (.md)")
    text = text.replace('<div class="stat-label">Pieces</div>', '<div class="stat-label">Frames</div>')
    text = text.replace('<div class="stat-label">Hearted here</div>', '<div class="stat-label">Circled here</div>')
    raw_arts = re.findall(r'<article[^>]+data-code="([^"]+)"[^>]*>(.*?)</article>', text, re.S)
    if raw_arts:
        arts = []
        for code, body in raw_arts:
            tm = re.search(r'<h3[^>]*>(.*?)</h3>', body, re.S)
            title = re.sub(r'<[^>]+>', '', tm.group(1)).strip() if tm else code
            im = re.search(r'<img[^>]+src="([^"]+)"[^>]*>', body)
            src = im.group(1) if im else ""
            wm = re.search(r'width="(\d+)"', im.group(0)) if im else None
            hm = re.search(r'height="(\d+)"', im.group(0)) if im else None
            arts.append((code, title, src, wm.group(1) if wm else "640", hm.group(1) if hm else "360"))
        mdate = re.match(r'(\d{4}-\d{2}-\d{2})', stem)
        roll_label = f"ROLL {mdate.group(1)}" if mdate else "ROLL"
        sheet = _build_cut_film_sheet(arts, roll_label)
        if 'class="cs-sheet"' in text:
            text = re.sub(r'\n?\s*<section class="cs-sheet"[^>]*>.*?</section>', sheet, text, count=1, flags=re.S)
        else:
            text = re.sub(r'(<p class="deck">.*?</p>)', lambda m: m.group(1) + sheet, text, count=1, flags=re.S)
    return text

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
