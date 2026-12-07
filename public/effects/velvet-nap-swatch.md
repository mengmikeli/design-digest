---
title: A velvet swatch whose pile you brush
slug: velvet-nap-swatch
summary: A fabric swatch on a product card where dragging across the velvet turns its pile, leaving soft lighter trails that catch the light, with colour chips and a Smooth button that lays the pile flat again.
pieces: D1207-W2
sources: https://x.com/ClodronStudio/status/2129652167967473839
credit: Idea and look by Clodron (@ClodronStudio), "Velvet Nap Swatch" from their component showcase. No source code was linked; this guide is an independent reimplementation in Canvas 2D written from the video, not the original code.
requires: Canvas 2D and requestAnimationFrame (all current browsers). The soft trails use the canvas `filter` property; where a browser lacks it, the trails draw without the blur and still work. No libraries.
---

# A velvet swatch whose pile you brush

## What it looks like

A product card for a fabric sample. On the left, a deep green velvet swatch with pinked (zigzag) edges, a fine fibre grain and a small label tag. Drag the pointer across it and the pile turns under your stroke: a soft, lighter band follows the path, like running a finger against the nap of real velvet. Brushing with the grain (downward) barely shows; brushing against it shows most. On the right, colour chips switch the swatch to Oxblood or Midnight while keeping your marks, and a Smooth button eases the pile flat again.

## When to use it

Material pickers and product pages where touch is the point: textiles, upholstery, paint and finish samples, or any "feel the material" moment. It also works as a playful empty state. It is a toy, so keep it to one swatch per view.

## How it works

- The swatch is a low-resolution field (96 x 72 cells). Each cell stores the direction its pile leans, a unit vector. At rest every cell leans down, `(0, 1)`.
- A stroke turns cells within a brush radius toward the stroke direction, with a smooth falloff, so a drag leaves a soft trail. The vector is renormalised after each blend.
- Brightness per cell is how far the pile has turned from rest: `(1 - ny) / 2`. Reversed pile (brushed upward) is brightest, sideways is half, with-the-grain is unchanged. Colour is a mix between a dark and a light tone of the chosen fabric.
- The field is written to a tiny canvas with `putImageData`, then drawn scaled up with smoothing and a small blur, which turns the cells into soft velvet bands. A full-size random grain is laid over it in `overlay`, then a radial `multiply` darkens toward the edge.
- The pinked edge is a `Path2D` zigzag used as a clip. The drop shadow is a CSS `drop-shadow` on the wrapper so it follows the teeth.
- Smooth eases every cell back to rest over about 0.6 s. The canvas only redraws when the field changed.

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
<title>Velvet nap swatch</title>
<style>
  :root { --ink: #16161a; --muted: #77777f; --line: #e4e4e8; }
  html, body { margin: 0; min-height: 100%; background: #f4f4f5; font: 15px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--ink); }
  body { display: grid; place-items: center; min-height: 100vh; }
  .card { display: grid; grid-template-columns: 360px 260px; gap: 28px; align-items: center; padding: 26px; background: #fafafa; border-radius: 24px; box-shadow: 0 1px 0 #fff inset, 0 20px 50px rgba(0,0,0,.08); }
  .swatch { position: relative; width: 360px; height: 270px; filter: drop-shadow(0 6px 10px rgba(0,0,0,.18)); }
  .swatch canvas { width: 100%; height: 100%; display: block; cursor: crosshair; touch-action: none; }
  .tag { position: absolute; left: 16px; top: 16px; background: #fff; border-radius: 4px; padding: 5px 9px; font-size: 12px; box-shadow: 0 1px 3px rgba(0,0,0,.2); pointer-events: none; }
  .tag small { display: block; font-size: 9px; letter-spacing: .12em; color: var(--muted); }
  .eyebrow { font-size: 11px; letter-spacing: .16em; text-transform: uppercase; color: var(--muted); }
  h1 { font-size: 20px; font-weight: 600; margin: 6px 0 2px; }
  .spec { color: var(--muted); font-size: 13px; margin: 0 0 14px; }
  .colors { display: flex; flex-wrap: wrap; gap: 8px; border: 0; padding: 0; margin: 0 0 16px; }
  .colors label { display: inline-flex; align-items: center; gap: 7px; padding: 6px 11px; border: 1px solid var(--line); border-radius: 8px; cursor: pointer; font-size: 13px; }
  .colors input { position: absolute; opacity: 0; pointer-events: none; }
  .colors label:has(input:checked) { border-color: #999; background: #fff; }
  .colors label:has(input:focus-visible) { outline: 2px solid #3b82f6; outline-offset: 2px; }
  .dot { width: 12px; height: 12px; transform: rotate(45deg); border-radius: 2px; }
  .row { display: flex; align-items: center; gap: 12px; border-top: 1px solid var(--line); padding-top: 14px; }
  button { font: inherit; border: 0; background: #fff; border-radius: 999px; padding: 9px 16px; box-shadow: 0 1px 4px rgba(0,0,0,.12); cursor: pointer; }
  button:focus-visible { outline: 2px solid #3b82f6; outline-offset: 2px; }
  .hint { font-size: 12px; color: var(--muted); }
  @media (max-width: 720px) { .card { grid-template-columns: 1fr; } .swatch { width: min(360px, 86vw); height: calc(min(360px, 86vw) * .75); } }
</style>
</head>
<body>
<div class="card">
  <div class="swatch">
    <canvas id="velvet" role="img" aria-label="Velvet swatch. Drag across it to brush the pile; brushed areas catch the light."></canvas>
    <div class="tag"><small>VL-204</small><span id="tagName">Emerald</span></div>
  </div>
  <div>
    <div class="eyebrow">Textiles · Sample card</div>
    <h1>Silk velvet, cut pile</h1>
    <p class="spec">82% viscose, 18% silk · 380 g/m²</p>
    <fieldset class="colors" aria-label="Colour">
      <label><input type="radio" name="c" value="emerald" checked><span class="dot" style="background:#1f6b4f"></span>Emerald</label>
      <label><input type="radio" name="c" value="oxblood"><span class="dot" style="background:#6e1a28"></span>Oxblood</label>
      <label><input type="radio" name="c" value="midnight"><span class="dot" style="background:#23285e"></span>Midnight</label>
    </fieldset>
    <div class="row">
      <button id="smooth" type="button">≋ Smooth</button>
      <span class="hint">Brush across the swatch, then lay the pile flat.</span>
    </div>
  </div>
</div>
<script>
(() => {
  // ---- settings ----
  const GRID_W = 96, GRID_H = 72;     // nap field resolution (upscaled smoothly)
  const BRUSH = 4.2;                  // brush radius in grid cells
  const STRENGTH = 0.55;              // how fast the pile turns under the brush (0..1)
  const SHEEN = 0.9;                  // brightness of fully reversed pile
  const TEETH = 22;                   // pinked-edge teeth along the long side
  const COLORS = {
    emerald:  { name: "Emerald",  dark: [10, 62, 42],  lite: [70, 190, 140] },
    oxblood:  { name: "Oxblood",  dark: [74, 10, 22],  lite: [200, 70, 95] },
    midnight: { name: "Midnight", dark: [16, 18, 58],  lite: [96, 110, 210] }
  };

  const canvas = document.getElementById("velvet");
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const field = document.createElement("canvas"); field.width = GRID_W; field.height = GRID_H;
  const fctx = field.getContext("2d");
  const img = fctx.createImageData(GRID_W, GRID_H);

  // Nap direction per cell. Rest pile lies "down" (0, 1).
  const nx = new Float32Array(GRID_W * GRID_H), ny = new Float32Array(GRID_W * GRID_H).fill(1);
  let color = COLORS.emerald, W = 0, H = 0, DPR = 1, grain = null, dirty = true, smoothing = false;

  function resize() {
    DPR = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    grain = makeGrain(); dirty = true;
  }

  // Fine random fibre noise, drawn over the field with "overlay".
  function makeGrain() {
    const g = document.createElement("canvas"); g.width = canvas.width; g.height = canvas.height;
    const gx = g.getContext("2d"), d = gx.createImageData(g.width, g.height);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = 128 + (Math.random() - 0.5) * 70;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    gx.putImageData(d, 0, 0); return g;
  }

  // Pinked (zigzag) edge as a clip path, like a cut fabric sample.
  function pinked() {
    const w = canvas.width, h = canvas.height, t = w / TEETH, d = t * 0.5, p = new Path2D();
    p.moveTo(0, 0);
    for (let x = 0; x < w; x += t) { p.lineTo(x + t / 2, d); p.lineTo(x + t, 0); }
    for (let y = 0; y < h; y += t) { p.lineTo(w - d, y + t / 2); p.lineTo(w, y + t); }
    for (let x = w; x > 0; x -= t) { p.lineTo(x - t / 2, h - d); p.lineTo(x - t, h); }
    for (let y = h; y > 0; y -= t) { p.lineTo(d, y - t / 2); p.lineTo(0, y - t); }
    p.closePath(); return p;
  }

  function render() {
    // Sheen = how far the pile is turned away from rest: 0 flat, 1 fully reversed.
    const D = color.dark, L = color.lite, data = img.data;
    for (let i = 0; i < GRID_W * GRID_H; i++) {
      const s = Math.max(0, Math.min(1, (1 - ny[i]) / 2)) * SHEEN;
      data[i * 4]     = D[0] + (L[0] - D[0]) * s;
      data[i * 4 + 1] = D[1] + (L[1] - D[1]) * s;
      data[i * 4 + 2] = D[2] + (L[2] - D[2]) * s;
      data[i * 4 + 3] = 255;
    }
    fctx.putImageData(img, 0, 0);
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.clip(pinked());
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.filter = "blur(" + (2 * DPR) + "px)";
    ctx.drawImage(field, -4, -4, canvas.width + 8, canvas.height + 8);
    ctx.filter = "none";
    ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.35;
    ctx.drawImage(grain, 0, 0);
    // soft vignette: velvet looks darker toward the cut edge
    ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 1;
    const v = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.2, canvas.width / 2, canvas.height / 2, canvas.width * 0.7);
    v.addColorStop(0, "#fff"); v.addColorStop(1, "#9a9a9a");
    ctx.fillStyle = v; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  // Brush: turn the pile in cells near the stroke toward the stroke direction.
  function brush(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 0.2) return;
    const ux = dx / len, uy = dy / len, steps = Math.ceil(len);
    for (let s = 0; s <= steps; s++) {
      const cx = x0 + dx * (s / steps), cy = y0 + dy * (s / steps);
      const r = Math.ceil(BRUSH);
      for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(GRID_H - 1, Math.ceil(cy + r)); j++) {
        for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(GRID_W - 1, Math.ceil(cx + r)); i++) {
          const d = Math.hypot(i - cx, j - cy) / BRUSH;
          if (d > 1) continue;
          const k = STRENGTH * (1 - d * d), n = j * GRID_W + i;
          let a = nx[n] + (ux - nx[n]) * k, b = ny[n] + (uy - ny[n]) * k;
          const m = Math.hypot(a, b) || 1; nx[n] = a / m; ny[n] = b / m;
        }
      }
    }
    dirty = true;
  }

  let last = null;
  const toGrid = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * GRID_W, (e.clientY - r.top) / r.height * GRID_H]; };
  canvas.addEventListener("pointerdown", e => { last = toGrid(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    const p = toGrid(e);
    // A mouse brushes while hovering too (as in a showcase); touch brushes while dragging.
    if (last) brush(last[0], last[1], p[0], p[1]);
    last = (e.pointerType === "mouse" || e.buttons) ? p : null;
  });
  canvas.addEventListener("pointerleave", () => { last = null; });
  canvas.addEventListener("pointerup", e => { if (e.pointerType !== "mouse") last = null; });

  document.getElementById("smooth").addEventListener("click", () => {
    if (reduce) { nx.fill(0); ny.fill(1); dirty = true; } else smoothing = true;
  });
  document.querySelectorAll('input[name="c"]').forEach(r => r.addEventListener("change", () => {
    color = COLORS[r.value]; document.getElementById("tagName").textContent = color.name; dirty = true;
  }));

  function frame() {
    if (smoothing) {
      // ease every cell back to rest, ~0.6 s
      let moving = false;
      for (let n = 0; n < nx.length; n++) {
        nx[n] *= 0.85; ny[n] += (1 - ny[n]) * 0.15;
        if (Math.abs(nx[n]) > 0.002 || 1 - ny[n] > 0.002) moving = true;
      }
      if (!moving) { nx.fill(0); ny.fill(1); smoothing = false; }
      dirty = true;
    }
    if (dirty) { render(); dirty = false; }
    requestAnimationFrame(frame);
  }
  addEventListener("resize", resize); resize();
  // expose for tests and demos
  window.velvet = { brush, field: { nx, ny } };
  requestAnimationFrame(frame);
})();
</script>
</body>
</html>
```

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| `GRID_W`, `GRID_H` | `96`, `72` | Field resolution. Higher gives finer trails and costs more per redraw. Keep the aspect of the swatch. |
| `BRUSH` | `4.2` | Brush radius in cells. Wider reads as a palm, narrower as a fingertip. |
| `STRENGTH` | `0.55` | How quickly the pile turns under the brush. Lower needs several passes, like real velvet. |
| `SHEEN` | `0.9` | How bright fully reversed pile gets (0 to 1). |
| `TEETH` | `22` | Pinked teeth along the long edge. |
| `COLORS` | Emerald, Oxblood, Midnight | Each fabric is a dark tone (pile at rest) and a light tone (pile reversed). |
| blur in `render()` | `2px` x DPR | Softness of the trails. |

## Accessibility and reduced motion

- The swatch is decoration on top of real content: the fabric name, composition, colour radios and the Smooth button are all HTML controls and work with the keyboard. The canvas has `role="img"` and an `aria-label` that says what dragging does.
- Brushing only happens under the user's own pointer, so nothing moves by itself. Under `prefers-reduced-motion: reduce` the Smooth button resets the pile at once instead of easing.
- On touch, the swatch uses `touch-action: none` so a drag brushes instead of scrolling; keep the swatch smaller than the screen so the page can still be scrolled around it.

## Performance notes

A redraw is one 96 x 72 `putImageData`, one scaled `drawImage` with a blur, and two full-size composites. It only runs on frames where the field changed (while brushing or smoothing). The grain canvas is generated once per resize. Device pixel ratio is capped at 2. If the blur filter is slow on a low-end phone, drop it and raise the grid resolution a little instead.

## Source

- Post: https://x.com/ClodronStudio/status/2129652167967473839 ("Velvet Nap Swatch from the Clodron component showcase", Clodron)
- No source code was linked with the post. This guide was written from the video as an independent reimplementation.
