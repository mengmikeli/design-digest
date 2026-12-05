---
title: Type wound along a turning torus knot
slug: torus-knot-type
summary: Lines of text laid along a 3D torus knot that slowly turns, with near glyphs bright and far glyphs faded, and a few words set as coloured label chips.
pieces: D1206-G2
sources: https://x.com/iamnotsrc/status/2129293478693572789
credit: Look by src (@iamnotsrc), who posted "torus type" as a follow-up to "helix type". This guide is an independent reimplementation of the look in the video in 2D canvas; it is not the original code.
requires: Canvas 2D and requestAnimationFrame (all current browsers). No libraries.
---

# Type wound along a turning torus knot

## What it looks like

On a black background, a single strand of white monospace text winds through itself as a knotted loop. The knot turns slowly in 3D. Letters on the near side of the strand are larger and bright; letters on the far side shrink and fade, so the depth reads without any lighting. Every few words, one word is set inside a solid coloured chip (teal, magenta, green, yellow, blue, red), like labels riding the strand. You can drag to spin it.

## When to use it

Hero or loading moments where a short phrase should feel like an object: a product tagline, a list of features, a set of tags. It works best with short, repeated text; long copy is unreadable on the back of the knot.

## How it works

- A (p, q) torus knot is sampled as a 3D curve: `x = (R + r·cos(q·t))·cos(p·t)`, `y = (R + r·cos(q·t))·sin(p·t)`, `z = r·sin(q·t)`. `p = 2, q = 3` gives a trefoil.
- The curve is sampled densely and its cumulative arc length is stored, so characters can be placed at equal arc-length steps. Without this, letters bunch up where the curve moves slowly.
- Each frame, every glyph's point is rotated (Y then X), given a simple perspective divide, and drawn with `fillText` rotated to the strand's screen-space tangent. The tangent comes from projecting the previous sample too.
- Glyphs are sorted far to near before drawing (painter's algorithm), so the strand crosses over and under itself correctly.
- Size and opacity scale with depth. Chip words get a filled rectangle behind each letter and black text.
- Pointer drag adds rotation; on release, the spin eases back to the auto speed.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Type on a torus knot</title>
<style>
  html, body { margin: 0; height: 100%; background: #000; }
  canvas { display: block; width: 100vw; height: 100vh; cursor: grab; }
  canvas:active { cursor: grabbing; }
</style>
</head>
<body>
<canvas id="c" aria-label="Lines of text wound along a slowly turning torus knot, with coloured label chips"></canvas>
<script>
(() => {
  // ---- settings ----
  const TEXT = "LIVE TOKENS \u2022 DEEP HISTORY, NO GAPS \u2022 ANY NETWORK \u2022 UNDER ONE ENDPOINT \u2022 ";
  const P = 2, Q = 3;            // torus knot winding numbers (2,3 = trefoil)
  const R = 1.0, r = 0.42;       // major and minor radius of the knot's torus
  const GLYPHS = 420;            // characters placed along the curve
  const FONT_PX = 13;            // glyph size at depth 0
  const CHIP_EVERY = 9;          // one coloured chip every N words
  const SPEED = 0.18;            // radians per second of auto spin
  const CHIP_COLORS = ["#16c2a3", "#e64fd2", "#2de05a", "#d8d02a", "#3b3bff", "#b0122b"];

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, DPR = 1;

  function resize() {
    DPR = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  addEventListener("resize", resize); resize();

  // Point on a (P,Q) torus knot at parameter t in [0, 2pi).
  function knot(t) {
    const c = R + r * Math.cos(Q * t);
    return [c * Math.cos(P * t), c * Math.sin(P * t), r * Math.sin(Q * t)];
  }

  // Lay characters out at equal arc length so spacing stays even.
  const SAMPLES = 4000, pts = [], acc = [0];
  for (let i = 0; i <= SAMPLES; i++) pts.push(knot((i / SAMPLES) * Math.PI * 2));
  for (let i = 1; i <= SAMPLES; i++) {
    const a = pts[i - 1], b = pts[i];
    acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const total = acc[SAMPLES];
  function atLength(s) {
    let lo = 0, hi = SAMPLES;
    while (lo < hi) { const m = (lo + hi) >> 1; acc[m] < s ? (lo = m + 1) : (hi = m); }
    return Math.max(1, lo);
  }

  // Build the glyph list; mark whole words as chips every CHIP_EVERY words.
  const glyphs = [];
  let word = 0, chipColor = null;
  for (let i = 0; i < GLYPHS; i++) {
    const ch = TEXT[i % TEXT.length];
    if (ch === " ") { word++; chipColor = (word % CHIP_EVERY === 0) ? CHIP_COLORS[(word / CHIP_EVERY) % CHIP_COLORS.length] : null; }
    const k = atLength((i / GLYPHS) * total);
    glyphs.push({ ch, k, chip: ch === " " ? null : chipColor });
  }

  let rotX = 0.5, rotY = 0, dragging = false, lastX = 0, lastY = 0, velY = SPEED;
  canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (!dragging) return;
    rotY += (e.clientX - lastX) * 0.008; rotX += (e.clientY - lastY) * 0.008;
    velY = (e.clientX - lastX) * 0.5; lastX = e.clientX; lastY = e.clientY;
  });
  addEventListener("pointerup", () => { dragging = false; });

  function project(p) {
    const [x0, y0, z0] = p;
    const cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
    const x1 = x0 * cy + z0 * sy, z1 = -x0 * sy + z0 * cy;
    const y2 = y0 * cx - z1 * sx, z2 = y0 * sx + z1 * cx;
    const scale = Math.min(W, H) * 0.32, persp = 3 / (3 + z2);
    return [W / 2 + x1 * scale * persp, H / 2 + y2 * scale * persp, z2, persp];
  }

  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    if (!dragging && !reduce) { velY += (SPEED - velY) * 0.03; rotY += velY * dt; }
    ctx.clearRect(0, 0, W, H);

    const items = glyphs.map(g => {
      const a = project(pts[g.k - 1]), b = project(pts[g.k]);
      return { g, x: b[0], y: b[1], z: b[2], s: b[3], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    });
    items.sort((m, n) => n.z - m.z); // far first, near last

    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const it of items) {
      const depth = (1 - it.z) / 2;                 // ~0 far, ~1 near
      const alpha = 0.25 + 0.75 * Math.max(0, Math.min(1, depth));
      const px = FONT_PX * it.s;
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.ang); // glyphs follow the strand like a ribbon
      if (it.g.chip) {
        ctx.globalAlpha = alpha; ctx.fillStyle = it.g.chip;
        ctx.fillRect(-px * 0.36, -px * 0.62, px * 0.72, px * 1.24);
        ctx.fillStyle = "#000";
      } else {
        ctx.globalAlpha = alpha; ctx.fillStyle = "#fff";
      }
      ctx.font = `600 ${px}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.fillText(it.g.ch, 0, 0);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
</script>
</body>
</html>
```

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| `TEXT` | a short repeated tagline | The words on the strand. Short repeated phrases read best. |
| `P`, `Q` | `2`, `3` | Knot winding. `3, 4` or `2, 5` give busier knots; `1, n` is a plain coil around a torus. |
| `R`, `r` | `1.0`, `0.42` | Size of the torus the knot rides on. A bigger `r` makes deeper crossings. |
| `GLYPHS` | `420` | Characters along the whole loop. Raise it for denser text; keep spacing about one character wide. |
| `FONT_PX` | `13` | Glyph size at mid depth. |
| `CHIP_EVERY` | `9` | One chip word every N words. |
| `SPEED` | `0.18` | Auto spin in radians per second. |
| `CHIP_COLORS` | six saturated colours | Chip fills. |

## Accessibility and reduced motion

- Text on the back of the knot is reversed and faded, so do not put anything only here: repeat the phrase as real text nearby, or give the canvas an `aria-label` with the words (the example does).
- Under `prefers-reduced-motion: reduce` the auto spin is off and the knot holds still; dragging still works because the user starts it.
- Keep contrast on the near side high (white on black here); the faded back side is decoration.

## Performance notes

About 400 `fillText` calls a frame on one canvas, plus a sort. That is cheap on desktop and fine on phones; if you raise `GLYPHS` into the thousands, cache each character into a small offscreen canvas and draw images instead of text. The device pixel ratio is capped at 2.

## Source

- Post: https://x.com/iamnotsrc/status/2129293478693572789 ("torus type", src)
- Earlier post in the same series: https://x.com/iamnotsrc/status/2128931090538573871 ("helix type")
- No source code was linked with the post. This guide was written from the video as an independent reimplementation.
