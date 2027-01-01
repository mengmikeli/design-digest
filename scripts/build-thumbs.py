#!/usr/bin/env python3
"""Generate tiny static 160px-wide WebP thumbnails for animated/large report media."""
from __future__ import annotations
import os
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "public" / "reports" / "media"
THUMBS = MEDIA / "thumbs"
THUMBS.mkdir(parents=True, exist_ok=True)

created = 0
skipped = 0
orig_bytes = 0
thumb_bytes = 0
errors = 0

for src in sorted(MEDIA.glob("*.webp")):
    dst = THUMBS / src.name
    orig_bytes += src.stat().st_size
    if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
        skipped += 1
        thumb_bytes += dst.stat().st_size
        continue
    try:
        with Image.open(src) as im:
            im.seek(0)
            frame = im.convert("RGB")
            w, h = frame.size
            if w > 160:
                nh = max(1, round(h * 160 / w))
                frame = frame.resize((160, nh), Image.LANCZOS)
            frame.save(dst, "WEBP", quality=76, method=4)
            created += 1
            thumb_bytes += dst.stat().st_size
    except Exception as e:
        errors += 1
        print("ERR:", src.name, e)

print(f"created={created} skipped={skipped} errors={errors} orig={orig_bytes/1048576:.1f}MB thumbs={thumb_bytes/1048576:.2f}MB ratio={orig_bytes/max(1,thumb_bytes):.0f}x")
