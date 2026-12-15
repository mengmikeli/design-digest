#!/usr/bin/env python3
"""Build the agent-readable files under public/ from the published pages.

  reports/<name>.md, weekly/<name>.md   markdown twin of each report page
  effects/index.md                      index of implementation guides
  llms.txt                              site index for agents

Run it after the report pages and effects/*.md are final (publish.sh does). It reads only public
files, so its output is safe to commit. Idempotent.
"""
from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
BASE = "https://x.tasteful.work"


def text(fragment: str) -> str:
    s = re.sub(r"<[^>]+>", "", fragment)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def abs_url(href: str) -> str:
    href = html.unescape(href)
    return BASE + href if href.startswith("/") else href


def front_matter(path: Path) -> dict:
    raw = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n", raw, re.S)
    out: dict = {}
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                out[k.strip()] = v.strip()
    return out


def piece_md(art: str) -> str:
    code = re.search(r'data-code="([^"]+)"', art).group(1)
    h3 = re.search(r"<h3>(.*?)</h3>", art, re.S).group(1)
    nd = "New direction" in h3
    ins = "insight-tag" in h3
    title = text(re.sub(r'<span class="nd-tag[^"]*">.*?</span>', "", h3))
    lines = [f"### {title} ({code})" + (" [New direction]" if nd else "") + (" [Insight]" if ins else ""), ""]
    fig = re.search(r'<figure>.*?<img data-src="([^"]+)" alt="([^"]*)".*?</figure>', art, re.S)
    if fig:
        lines += [f"![{html.unescape(fig.group(2))}]({abs_url(fig.group(1))})", ""]
    for dt, dd in re.findall(r"<dt>(.*?)</dt><dd>(.*?)</dd>", art, re.S):
        lines.append(f"- **{text(dt)}:** {text(dd)}")
    if re.search(r"<dt>", art):
        lines.append("")
    tk = re.search(r'<p class="takeaway"><span class="takeaway-label">.*?</span>(.*?)</p>', art, re.S)
    if tk:
        lines += [f"**What you learn:** {text(tk.group(1))}", ""]
    actions = re.search(r'<p class="piece-actions">(.*?)</p>', art, re.S)
    if actions:
        for href, label in re.findall(r'<a class="pill-link" href="([^"]+)"[^>]*>(.*?)</a>', actions.group(1)):
            kind = "Repo" if "github.com" in href else "Implementation guide"
            lines.append(f"- **{kind}:** {abs_url(href)}")
        lines.append("")
    body = art.split("</div>", 1)[-1]
    body = re.sub(r"<ul class=\"link-list\">.*?</ul>", "", body, flags=re.S)
    for p in re.findall(r"<p>(.*?)</p>", body, re.S):
        lines += [text(p), ""]
    ul = re.search(r'<ul class="link-list">(.*?)</ul>', art, re.S)
    if ul:
        lines.append("Links:")
        for li in re.findall(r"<li[^>]*>(.*?)</li>", ul.group(1), re.S):
            a = re.search(r'<a [^>]*?href="([^"]+)"[^>]*>(.*?)</a>', li, re.S)
            title = re.search(r'<span class="lp-title">(.*?)</span>', a.group(2), re.S)   # a link preview row: the title span, not the image
            meta = re.search(r'<span class="link-meta">(.*?)</span>', li, re.S)
            label = title.group(1) if title else a.group(2)
            lines.append(f"- [{text(label)}]({abs_url(a.group(1))})" + (f" ({text(meta.group(1))})" if meta else ""))
        lines.append("")
    return "\n".join(lines)


def report_twin(path: Path, rel: str) -> str:
    src = path.read_text(encoding="utf-8")
    h1 = text(re.search(r"<h1>(.*?)</h1>", src, re.S).group(1))
    deck = re.search(r'<p class="deck">(.*?)</p>', src, re.S)
    spans = [text(s) for s in re.findall(r"<span>(.*?)</span>", re.search(r'<div class="mast-top">(.*?)</div>', src, re.S).group(1), re.S)]
    stats = [(text(a), text(b)) for a, b in re.findall(r'<div class="stat-label">(.*?)</div><div class="stat-value"[^>]*>(.*?)</div>', src, re.S)]
    page = f"{BASE}/{rel.replace('.md', '.html')}"
    out = [f"# {h1}", "", f"Markdown twin of {page}", ""]
    if spans:
        out += [" · ".join(s for s in spans if s), ""]
    if deck:
        out += [text(deck.group(1)), ""]
    for k, v in stats:
        if k.lower().startswith("hearted"):
            continue
        out.append(f"- **{k}:** {v}")
    out.append("")
    # Short list boxes: "From the hearts" (daily/ad hoc) and "Recalibration" (weekly). A <strong> lead-in stays bold.
    for box in re.findall(r'<section class="taught".*?</section>', src, re.S):
        h2 = re.search(r"<h2>(.*?)</h2>", box, re.S)
        heading = text(h2.group(1)) if h2 else "From the hearts"
        items = []
        for li in re.findall(r"<li>(.*?)</li>", box, re.S):
            lead = re.match(r"\s*<strong>(.*?)</strong>\s*(.*)", li, re.S)
            items.append(f"- **{text(lead.group(1))}:** {text(lead.group(2))}" if lead else f"- {text(li)}")
        out += [f"## {heading}", ""] + items + [""]
    for sec in re.finditer(r'<section id="([a-z]+)" class="block[^"]*">(.*?)</section>', src, re.S):
        sid, inner = sec.group(1), sec.group(2)
        heading = text(re.search(r"<h2>(.*?)</h2>", inner, re.S).group(1))
        out += [f"## {heading}", ""]
        if sid == "creators":
            for a, label in re.findall(r'<a [^>]*?href="([^"]+)"[^>]*>(.*?)</a>', inner, re.S):
                out.append(f"- [{text(label)}]({a})")
            out.append("")
            continue
        for art in re.findall(r"<article id=.*?</article>", inner, re.S):
            out.append(piece_md(art))
    out += ["---", "", f"Machine-readable data: {BASE}/api/pieces (JSON). Site index: {BASE}/llms.txt", ""]
    return "\n".join(out)


def main() -> int:
    twins = []
    for folder in ("reports", "weekly"):
        for page in sorted((PUBLIC / folder).glob("*.html")):
            rel = f"{folder}/{page.stem}.md"
            (PUBLIC / rel).write_text(report_twin(page, rel), encoding="utf-8")
            twins.append(rel)

    guides = []
    for g in sorted((PUBLIC / "effects").glob("*.md")):
        if g.name == "index.md":
            continue
        fm = front_matter(g)
        guides.append((g.stem, fm.get("title") or g.stem, fm.get("summary") or "", fm.get("pieces") or "", fm.get("repo") or ""))

    idx = ["# Implementation guides", "",
           "Agent-readable markdown guides for visual and UI effects, written to be implemented as-is: what it looks like, prerequisites, complete code, tunable parameters, accessibility and performance notes, and source credit.", "",
           f"Site index: {BASE}/llms.txt", ""]
    for slug, title, summary, pieces, repo in guides:
        line = f"- [{title}]({BASE}/effects/{slug}.md): {summary}"
        if pieces and not pieces.startswith("("):
            line += f" (piece {pieces})"
        if repo:
            line += f" Repo: {repo}"
        idx.append(line)
    idx.append("")
    (PUBLIC / "effects" / "index.md").write_text("\n".join(idx), encoding="utf-8")

    reports = json.loads((PUBLIC / "reports" / "index.json").read_text(encoding="utf-8"))
    reports = reports if isinstance(reports, list) else reports.get("reports", [])
    llms = [
        "# Design Digest",
        "",
        "> A curated collection of design craft (insight pieces that teach an interaction or design idea, web, mobile and graphics, plus design beyond code: brand, site design, motion, type and free assets), with daily and weekly reports, a searchable library, and agent-readable implementation guides. Every piece links to its source; pieces list a GitHub repo when the source links one.",
        "",
        "## Reports (markdown)",
        "",
    ]
    for r in reports:
        stem = r["file"].rsplit(".", 1)[0]
        llms.append(f"- [{r.get('title')} ({r.get('date')})]({BASE}/reports/{stem}.md): {r.get('note', '')}".rstrip())
    for rel in twins:
        if rel.startswith("weekly/"):
            llms.append(f"- [Weekly edition {Path(rel).stem}]({BASE}/{rel})")
    llms += ["", "## Implementation guides", "", f"- [All guides]({BASE}/effects/index.md)"]
    for slug, title, summary, _p, _r in guides:
        llms.append(f"- [{title}]({BASE}/effects/{slug}.md): {summary}")
    llms += [
        "",
        "## Data (JSON)",
        "",
        f"- [{BASE}/api/pieces]({BASE}/api/pieces): all pieces; query `section`, `q`, `liked`, `offset`, `limit`. Each piece has `title`, `summary`, `links`, `props`, `media`, `appearance`, optional `repo` (GitHub URL) and `guide` (path to its markdown guide), `insight` (teaches a transferable idea) and `takeaway` (one line: what you learn). `section=insight` lists every insight piece.",
        f"- [{BASE}/api/likes]({BASE}/api/likes): `{{ liked, count }}`",
        f"- [{BASE}/reports/index.json]({BASE}/reports/index.json): report list",
        "",
        "## Optional",
        "",
        f"- [Design system]({BASE}/theme.css): the stylesheet, with its tokens documented at the top",
        f"- [Home]({BASE}/): the human-facing site",
        "",
    ]
    (PUBLIC / "llms.txt").write_text("\n".join(llms), encoding="utf-8")
    print(f"wrote {len(twins)} markdown twins, effects/index.md ({len(guides)} guides), llms.txt")
    return 0


if __name__ == "__main__":
    sys.exit(main())
