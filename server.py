#!/usr/bin/env python3
"""Local Design Craft Collection server. Binds 127.0.0.1:8787, or PORT if set."""

from __future__ import annotations

import json
import os
import re
import sys
import tempfile
import threading
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8787"))
ROOT = Path(os.environ.get("ROOT") or Path(__file__).resolve().parent).expanduser().resolve()
LEDGER_PATH = Path(
    os.environ.get("LEDGER") or os.environ.get("LEDGER_PATH") or Path(__file__).resolve().parent / "ledger.json"
).expanduser().resolve()
REPORTS_INDEX = ROOT / "reports" / "index.json"
WEIGHT_DELTA = 0.25
LOCK = threading.Lock()

VOLUME_LABELS = {
    "insight": "Insight",
    "web": "Web & Front-End",
    "mobile": "Mobile & Native",
    "graphics": "Web Graphics",
    "design": "Design beyond code",
}

SOURCE_VOLUME = {
    "design-web": "web",
    "design-mobile": "mobile",
    "design-graphics": "graphics",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def atomic_write(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".ledger.", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(data, handle, indent=2, ensure_ascii=False)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def load_ledger() -> dict:
    with LEDGER_PATH.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def liked_codes(ledger: dict) -> list:
    return [p["code"] for p in ledger.get("pieces", []) if p.get("liked")]


def adjust_weight(store: dict, key: str, delta: float) -> None:
    current = float(store.get(key, 1.0))
    store[key] = round(current + delta, 2)


def apply_like(ledger: dict, code: str, liked: bool) -> dict:
    piece = None
    for entry in ledger.get("pieces", []):
        if entry.get("code") == code:
            piece = entry
            break
    if piece is None:
        raise KeyError(code)

    already = bool(piece.get("liked"))
    changed = already != liked
    if changed:
        piece["liked"] = liked
        if liked:
            piece["liked_at"] = now_iso()
            piece["liked_source"] = "mac-page"
        else:
            piece["liked_at"] = None
            piece["liked_source"] = None

        delta = WEIGHT_DELTA if liked else -WEIGHT_DELTA
        creator = piece.get("creator")
        if creator:
            weights = ledger.setdefault("creator_weights", {})
            adjust_weight(weights, creator, delta)
        topic_weights = ledger.setdefault("topic_weights", {})
        for tag in piece.get("topic_tags") or []:
            adjust_weight(topic_weights, tag, delta)

    history = ledger.setdefault("likes_history", [])
    if changed:
        history.append(
            {
                "at": now_iso(),
                "source": "mac-page",
                "codes": [code],
                "liked": liked,
                "prefix": piece.get("source_page"),
            }
        )
        ledger["updated_at"] = now_iso()

    return piece


def load_reports() -> list:
    if not REPORTS_INDEX.exists():
        return []
    try:
        data = json.loads(REPORTS_INDEX.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    return data if isinstance(data, list) else []


def piece_volume(piece: dict) -> str:
    if piece.get("volume") in VOLUME_LABELS:
        return piece["volume"]
    source = piece.get("source_page") or ""
    if source in SOURCE_VOLUME:
        return SOURCE_VOLUME[source]
    code = piece.get("code") or ""
    match = re.search(r"(?:^|-)([IWMGB])\d+$", code)
    if match:
        return {"I": "insight", "W": "web", "M": "mobile", "G": "graphics", "B": "design"}[match.group(1)]
    section = (piece.get("section") or "").lower()
    if "mobile" in section or "native" in section or "swift" in section:
        return "mobile"
    if "beyond code" in section:
        return "design"
    if "graphic" in section or "three.js" in section or "webgpu" in section:
        return "graphics"
    return "web"


def piece_appearance(piece: dict, reports: list) -> dict:
    source = piece.get("source_page") or ""
    code = piece.get("code") or ""
    volume = piece_volume(piece)
    if source in SOURCE_VOLUME:
        label = "Library · " + VOLUME_LABELS[volume]
        return {
            "kind": "library",
            "href": f"/#library/{volume}/{code.lower()}",
            "label": label,
        }
    edition = piece.get("edition") or ""
    date = edition
    if not date:
        match = re.search(r"(\d{4}-\d{2}-\d{2})", source)
        date = match.group(1) if match else ""
    report = None
    if date:
        for item in reports:
            if item.get("date") == date or item.get("file", "").startswith(date):
                report = item
                break
    file_name = (report or {}).get("file") or (f"{date}.html" if date else "")
    title = (report or {}).get("title") or date or "Report"
    href = f"/reports/{file_name}#{code.lower()}" if file_name else "/#reports"
    return {"kind": "report", "href": href, "label": title}



def public_date(value):
    if not value:
        return None
    s = str(value).strip()
    m = re.match(r"(\d{4}-\d{2}-\d{2})", s)
    if m:
        return m.group(1)
    m = re.match(r"(\d{1,2} [A-Za-z]{3,9} \d{4})", s)
    if m:
        return m.group(1)
    s = re.sub(r",\s*\d{1,2}:\d{2}(?::\d{2})?", "", s)
    return strip_locale_text(s) or None


def strip_locale_text(value):
    if not isinstance(value, str):
        return value
    value = re.sub(r"\s*\(Asia/Taipei\)\s*", " ", value, flags=re.I)
    value = re.sub(r"\s*Asia/Taipei\s*", " ", value, flags=re.I)
    value = re.sub(r"\s*UTC\s*[+-]\s*\d+(?::?\d{2})?\s*", " ", value, flags=re.I)
    value = re.sub(r"\s{2,}", " ", value)
    return value.strip()


def public_props(raw):
    src = raw if isinstance(raw, dict) else {}
    out = {}
    for key in ("author", "date", "engagement", "format"):
        if src.get(key):
            out[key] = public_date(src[key]) or src[key] if key == "date" else src[key]
    return out


def public_library(library):
    if not isinstance(library, dict):
        return {}
    def walk(node):
        if isinstance(node, str):
            return strip_locale_text(node)
        if isinstance(node, list):
            return [walk(x) for x in node]
        if isinstance(node, dict):
            return {k: walk(v) for k, v in node.items()}
        return node
    return walk(library)


def public_piece(piece: dict, reports: list) -> dict:
    title = piece.get("title") or piece.get("heading") or piece.get("code")
    media = piece.get("media") if isinstance(piece.get("media"), dict) else None
    thumb = piece.get("thumb") or (media or {}).get("src")
    summary = piece.get("summary")
    if isinstance(summary, str):
        summary = [summary] if summary else []
    elif not isinstance(summary, list):
        summary = []
    props = public_props(piece.get("props") if isinstance(piece.get("props"), dict) else {})
    links = piece.get("links") if isinstance(piece.get("links"), list) else []
    return {
        "code": piece.get("code"),
        "creator": piece.get("creator"),
        "url": piece.get("url"),
        "section": piece.get("section"),
        "topic_tags": piece.get("topic_tags") or [],
        "liked": bool(piece.get("liked")),
        "liked_at": public_date(piece.get("liked_at")),
        "title": title,
        "heading": piece.get("heading") or title,
        "summary": [strip_locale_text(s) for s in summary if s],
        "props": props,
        "links": links,
        "media": media,
        "thumb": thumb,
        "theme": piece.get("theme"),
        "theme_id": piece.get("theme_id"),
        "volume": piece_volume(piece),
        "appearance": piece_appearance(piece, reports),
        "edition": piece.get("edition"),
        "new_direction": bool(piece.get("new_direction")) if piece.get("new_direction") is not None else False,
        "insight": piece_volume(piece) == "insight" or bool(piece.get("insight")),
        "takeaway": (piece.get("takeaway") or "").strip() or None,
        "sort_order": piece.get("sort_order"),
    }


def piece_search_blob(piece: dict) -> str:
    summary = piece.get("summary") or []
    if isinstance(summary, list):
        summary_text = " ".join(str(x) for x in summary)
    else:
        summary_text = str(summary)
    props = piece.get("props") or {}
    parts = [
        piece.get("code"),
        piece.get("title"),
        piece.get("heading"),
        piece.get("creator"),
        piece.get("section"),
        piece.get("theme"),
        summary_text,
        props.get("author") if isinstance(props, dict) else "",
        " ".join(piece.get("topic_tags") or []),
    ]
    return " ".join(str(p) for p in parts if p).lower()


def filter_public_pieces(pieces: list, query: dict) -> list:
    section = (query.get("section") or [""])[0].strip().lower()
    q = (query.get("q") or [""])[0].strip().lower()
    liked_raw = (query.get("liked") or [""])[0].strip().lower()
    liked_filter = None
    if liked_raw in ("1", "true", "yes"):
        liked_filter = True
    elif liked_raw in ("0", "false", "no"):
        liked_filter = False
    out = []
    for piece in pieces:
        if section and section != "all" and piece.get("volume") != section and not (section == "insight" and piece.get("insight")):
            continue
        if liked_filter is not None and bool(piece.get("liked")) != liked_filter:
            continue
        if q and q not in piece_search_blob(piece):
            continue
        out.append(piece)
    return out


def safe_join(base: Path, *parts: str) -> Path | None:
    target = base
    for part in parts:
        if not part or part in (".", "..") or "/" in part or "\\" in part:
            return None
        target = target / part
    try:
        target.resolve().relative_to(base.resolve())
    except (ValueError, OSError):
        return None
    return target


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write("%s - %s\n" % (self.log_date_time_string(), fmt % args))

    def _send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _path(self) -> str:
        return urlparse(self.path).path

    def translate_path(self, path: str) -> str:
        parsed = urlparse(path).path
        # Compat: serve /weekly/media/* from reports/media when the old copy is absent.
        if parsed.startswith("/weekly/media/"):
            name = Path(parsed[len("/weekly/media/") :]).name
            mapped = safe_join(ROOT / "reports" / "media", name)
            if mapped is not None:
                if mapped.is_file() or not (ROOT / "weekly" / "media" / name).is_file():
                    return str(mapped)
        return super().translate_path(path)

    def do_GET(self) -> None:
        path = self._path()
        if path == "/api/likes":
            try:
                with LOCK:
                    ledger = load_ledger()
                    codes = liked_codes(ledger)
                self._send_json({"liked": codes, "count": len(codes)})
            except Exception as exc:
                self._send_json({"error": str(exc)}, 500)
            return
        if path == "/api/pieces":
            try:
                query = parse_qs(urlparse(self.path).query)
                with LOCK:
                    ledger = load_ledger()
                    reports = load_reports()
                    pieces = [public_piece(p, reports) for p in ledger.get("pieces", [])]
                    library = public_library(ledger.get("library") or {})
                filtered = filter_public_pieces(pieces, query) if any(
                    query.get(k) for k in ("section", "q", "liked", "offset", "limit")
                ) else pieces
                # paging only when offset or limit is provided; default remains the full list
                total = len(filtered)
                offset_raw = (query.get("offset") or [""])[0]
                limit_raw = (query.get("limit") or [""])[0]
                payload = {
                    "pieces": filtered,
                    "count": total,
                    "total": total,
                    "liked": [p["code"] for p in pieces if p.get("liked")],
                    "liked_count": sum(1 for p in pieces if p.get("liked")),
                    "library": library,
                }
                if offset_raw or limit_raw:
                    try:
                        offset = max(0, int(offset_raw or "0"))
                    except ValueError:
                        offset = 0
                    try:
                        limit = int(limit_raw) if limit_raw else total
                    except ValueError:
                        limit = total
                    if limit < 0:
                        limit = 0
                    payload["offset"] = offset
                    payload["limit"] = limit
                    payload["pieces"] = filtered[offset: offset + limit]
                    payload["count"] = len(payload["pieces"])
                    payload["total"] = total
                self._send_json(payload)
            except Exception as exc:
                self._send_json({"error": str(exc)}, 500)
            return
        if path == "/api/like":
            self._send_json({"error": "POST only"}, 405)
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self._path() != "/api/like":
            self.send_error(404, "Not found")
            return
        length = int(self.headers.get("Content-Length") or "0")
        if length < 0 or length > 8192:
            self._send_json({"error": "invalid body"}, 400)
            return
        raw = self.rfile.read(length) if length else b""
        try:
            body = json.loads(raw.decode("utf-8") or "{}")
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json({"error": "invalid json"}, 400)
            return
        code = body.get("code")
        liked = body.get("liked")
        if not isinstance(code, str) or not code.strip():
            self._send_json({"error": "code is required"}, 400)
            return
        if not isinstance(liked, bool):
            self._send_json({"error": "liked must be a boolean"}, 400)
            return
        code = code.strip()
        try:
            with LOCK:
                ledger = load_ledger()
                piece = apply_like(ledger, code, liked)
                atomic_write(LEDGER_PATH, ledger)
                codes = liked_codes(ledger)
            self.log_message("like %s liked=%s changed_state_saved", code, liked)
            self._send_json(
                {
                    "ok": True,
                    "code": code,
                    "liked": bool(piece.get("liked")),
                    "liked_at": public_date(piece.get("liked_at")),
                    "liked_codes": codes,
                    "count": len(codes),
                }
            )
        except KeyError:
            self._send_json({"error": "unknown code"}, 400)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)

    def end_headers(self) -> None:
        path = self._path()
        if (
            path in ("/", "/index.html", "/reports/index.json", "/weekly/index.json")
            or path.startswith("/api/")
        ):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main() -> None:
    os.chdir(ROOT)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"design-digest-local listening on http://{HOST}:{PORT}", flush=True)
    print("local server ready", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
