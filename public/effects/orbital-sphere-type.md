---
title: Orbital type, text wound into a turning sphere
slug: orbital-sphere-type
summary: One strand of text spirals from pole to pole into a sphere that slowly turns, with near glyphs bright and far glyphs faded, coloured label chips along the strand, and a wind-in, hold and unwind loop.
pieces: D1207-G1
sources: https://x.com/iamnotsrc/status/2129657124435501194
credit: Look by src (@iamnotsrc), who posted "orbital type" after "helix type" and "torus type". This guide is an independent reimplementation of the look in the video in 2D canvas; it is not the original code. It shares its approach with the torus-knot-type guide on this site.
requires: Canvas 2D and requestAnimationFrame (all current browsers). No libraries.
---

# Orbital type, text wound into a turning sphere

## What it looks like

On black, a single strand of white monospace text winds in from the top, ring after ring, until it forms a globe. The globe is tilted toward you and turns slowly. Glyphs on the near side are bigger and bright; on the far side they are small, faded and read backwards, which gives depth without lighting. Some words ride in solid coloured chips (teal, magenta, green, yellow, blue, red, white). After a hold, the strand unwinds from the top and the loop starts again. You can drag to spin it.

## When to use it

A hero or loading moment where a short phrase or a set of tags should feel like an object, such as a product tagline or a list of supported things. Short, repeated text reads best.

## How it works

- The strand is a spherical spiral: the polar angle runs from near one pole to near the other while the azimuth makes `TURNS` loops. `x = sin(θ)cos(φ)`, `y = cos(θ)`, `z = sin(θ)sin(φ)`.
- The curve is sampled densely and its arc length accumulated, so characters sit at equal distances. Without this the letters bunch up at the poles.
- Each frame every visible glyph is rotated (Y, then the tilt on X), given a perspective divide and drawn with `fillText`, rotated to the strand's tangent on screen (from the previous sample).
- Glyphs are sorted far to near (painter's algorithm). Size and opacity follow depth.
- The wind-in and unwind are a visible window `[from, to]` along the strand, eased with a cubic: `to` grows from 0 to 1, holds, then `from` grows to 1.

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
<title>Orbital type</title>
<style>
  html, body { margin: 0; height: 100%; background: #000; }
  canvas { display: block; width: 100vw; height: 100vh; cursor: grab; }
  canvas:active { cursor: grabbing; }
</style>
</head>
<body>
<canvas id="c" aria-label="A strand of text spiralling into a turning sphere, with coloured label chips: Live prices, deep history, no gaps, any chain, one endpoint"></canvas>
<script>
(() => {
  // ---- settings ----
  const TEXT = "LIVE PRICES, DEEP HISTORY, NO GAPS \u2733 ANY TOKEN \u2733 ANY CHAIN \u2733 ONE ENDPOINT \u2733 ";
  const TURNS = 11;              // how many times the strand circles the sphere, pole to pole
  const GLYPHS = 1150;           // characters along the whole strand
  const FONT_PX = 9;             // glyph size at depth 0
  const CHIP_EVERY = 3;          // one coloured chip every N words
  const SPEED = 0.35;            // auto spin, radians per second
  const TILT = 0.38;             // tilt of the sphere toward the viewer (radians)
  const BUILD = 3.0, HOLD = 4.0, UNWIND = 2.0; // seconds for wind in, hold, wind out
  const CHIP_COLORS = ["#16c2a3", "#e64fd2", "#2de05a", "#d8d02a", "#3b3bff", "#d0122b", "#f2f2f2"];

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

  // Spherical spiral: polar angle runs pole to pole while the azimuth makes TURNS loops.
  function spiral(u) {
    const theta = Math.PI * (0.06 + 0.88 * u), phi = Math.PI * 2 * TURNS * u;
    return [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
  }

  // Equal arc-length spacing so letters do not crowd near the poles.
  const SAMPLES = 8000, pts = [], acc = [0];
  for (let i = 0; i <= SAMPLES; i++) pts.push(spiral(i / SAMPLES));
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

  const glyphs = [];
  let word = 0, chip = null;
  for (let i = 0; i < GLYPHS; i++) {
    const ch = TEXT[i % TEXT.length];
    if (ch === " ") { word++; chip = word % CHIP_EVERY === 0 ? CHIP_COLORS[(word / CHIP_EVERY) % CHIP_COLORS.length] : null; }
    glyphs.push({ ch, k: atLength((i / GLYPHS) * total), chip: ch === " " ? null : chip, u: i / GLYPHS });
  }

  let rotY = 0, rotX = TILT, dragging = false, lastX = 0, lastY = 0, vel = SPEED;
  canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (!dragging) return;
    rotY += (e.clientX - lastX) * 0.008; rotX += (e.clientY - lastY) * 0.008;
    vel = (e.clientX - lastX) * 0.5; lastX = e.clientX; lastY = e.clientY;
  });
  addEventListener("pointerup", () => { dragging = false; });

  function project(p) {
    const [x0, y0, z0] = p;
    const cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
    const x1 = x0 * cy + z0 * sy, z1 = -x0 * sy + z0 * cy;
    const y2 = y0 * cx - z1 * sx, z2 = y0 * sx + z1 * cx;
    const scale = Math.min(W, H) * 0.36, persp = 3.2 / (3.2 + z2);
    return [W / 2 + x1 * scale * persp, H / 2 + y2 * scale * persp, z2, persp];
  }

  // Visible window along the strand: [from, to] in 0..1.
  function windowAt(t) {
    if (reduce) return [0, 1];
    const cycle = BUILD + HOLD + UNWIND, s = t % cycle;
    const ease = x => 1 - Math.pow(1 - x, 3);
    if (s < BUILD) return [0, ease(s / BUILD)];
    if (s < BUILD + HOLD) return [0, 1];
    return [ease((s - BUILD - HOLD) / UNWIND), 1];
  }

  const start = performance.now();
  let prev = start;
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    if (!dragging && !reduce) { vel += (SPEED - vel) * 0.03; rotY += vel * dt; }
    const [from, to] = windowAt((now - start) / 1000);
    ctx.clearRect(0, 0, W, H);
    const items = [];
    for (const g of glyphs) {
      if (g.u < from || g.u > to) continue;
      const a = project(pts[g.k - 1]), b = project(pts[g.k]);
      items.push({ g, x: b[0], y: b[1], z: b[2], s: b[3], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) });
    }
    items.sort((m, n) => n.z - m.z); // far first
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const it of items) {
      const near = Math.max(0, Math.min(1, (1 - it.z) / 2));
      const px = FONT_PX * it.s * (0.8 + 0.5 * near);
      ctx.save();
      ctx.translate(it.x, it.y); ctx.rotate(it.ang);
      ctx.globalAlpha = 0.3 + 0.7 * near;
      ctx.font = `600 ${px}px ui-monospace, Menlo, Consolas, monospace`;
      if (it.g.chip) {
        ctx.fillStyle = it.g.chip;
        ctx.fillRect(-px * 0.36, -px * 0.62, px * 0.72, px * 1.24);
        ctx.fillStyle = it.g.chip === "#f2f2f2" ? "#000" : "#fff";
      } else ctx.fillStyle = "#fff";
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
| `TEXT` | a short repeated tagline | The words on the strand. |
| `TURNS` | `11` | Rings from pole to pole. More turns need more `GLYPHS` and a smaller `FONT_PX`. |
| `GLYPHS` | `1150` | Characters along the strand. Keep spacing about one character wide. |
| `FONT_PX` | `9` | Glyph size at mid depth (near glyphs are drawn up to about 1.3x). |
| `CHIP_EVERY` | `3` | One chip word every N words. |
| `SPEED` | `0.35` | Auto spin in radians per second. |
| `TILT` | `0.38` | How far the globe leans toward the viewer. |
| `BUILD`, `HOLD`, `UNWIND` | `3`, `4`, `2` s | The loop timing. |
| `CHIP_COLORS` | seven colours | Chip fills; the white chip gets black text. |

## Accessibility and reduced motion

- Text on the back of the sphere is mirrored and faded, so it is decoration. Put the phrase in real text nearby or in the canvas `aria-label` (the example does).
- Under `prefers-reduced-motion: reduce` the sphere is drawn complete and still: no wind-in, no unwind, no auto spin. Dragging still works because the user starts it.
- Keep the near side high contrast (white on black).

## Performance notes

About 1,150 `fillText` calls and a sort per frame on one canvas, fine on desktop and recent phones. For thousands of glyphs, pre-render each character to a small offscreen canvas and draw images instead. Device pixel ratio is capped at 2. Pause the loop when the canvas is off screen (an `IntersectionObserver`) if it sits in a long page.

## Source

- Post: https://x.com/iamnotsrc/status/2129657124435501194 ("orbital type", src)
- Earlier posts in the series: https://x.com/iamnotsrc/status/2128931090538573871 ("helix type") and https://x.com/iamnotsrc/status/2129293478693572789 ("torus type")
- No source code was linked with the post. This guide was written from the video as an independent reimplementation.
