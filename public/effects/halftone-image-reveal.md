---
title: Halftone image reveal
slug: halftone-image-reveal
summary: An image card that starts as blurry halftone noise, sharpens into a crisp black-and-white dot print, then floods into full colour from one corner along a ragged edge.
pieces: D1212-W2
sources: https://x.com/stoicdesignn/status/2131431017319989717
credit: Idea and look by stoic (@stoicdesignn), "image reveal with halftone effect", shown on an image-generation card. No source code was linked; this guide is an independent reimplementation in Canvas 2D written from the video, not the original code.
requires: Canvas 2D, Path2D and requestAnimationFrame (all current browsers). No libraries.
---

# Halftone image reveal

## What it looks like

A portrait card on a dark page. While the image "loads", the card shows a soft, shifting field of grey halftone dots. Over about a second the field sharpens into a clean dot print of the picture: big dots in the highlights, small ones in the shadows. After a short hold, colour breaks through from the bottom-left corner and spreads across the card along a ragged, grainy front, eating the dots until the full-colour image is left. A Generate button plays it again with a new image.

## When to use it

Image generators, galleries and product pages where an image arrives after a wait: it turns the wait into a print coming off the press. Also works as a one-off hero reveal. Avoid it on long grids where every thumbnail would animate at once.

## How it works

- Two canvases: a hidden source canvas holding the full-colour image, and the visible card.
- The card is split into a grid of 6 px cells. Each cell has a luminance (sampled from the source) and a reveal threshold.
- Blur without a blur filter: the source is drawn into a tiny canvas (as few as 6% of the grid size) and scaled back up to the grid with smoothing. Raising that resolution over time makes the dot print come into focus. A little per-cell noise on top makes the early field shimmer.
- Each frame draws the colour image first, then paints every unrevealed cell with the paper colour and a dot whose radius is `sqrt(luminance) * cell * 0.55`. All dots go into one `Path2D` and are filled in a single call.
- The reveal threshold for a cell is its position along the bottom-left to top-right diagonal plus blocky and fine value noise. A cell shows colour once the eased progress passes its threshold, which gives the ragged front.

## Prerequisites

None. One HTML file. To use your own image, replace `paintSource()` with a `drawImage()` of a loaded image. The image must be same-origin or served with CORS headers (and `img.crossOrigin = "anonymous"`), because the luminance step reads pixels with `getImageData`.

## Implementation

Save as `index.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Halftone image reveal</title>
<style>
  html, body { margin: 0; min-height: 100%; background: #0b0b0c; color: #c9c9cf; font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { min-height: 100vh; display: grid; place-items: center; }
  figure { margin: 0; display: grid; gap: 10px; }
  canvas { width: 280px; height: 360px; border-radius: 14px; display: block; background: #111; }
  figcaption { display: flex; gap: 10px; align-items: center; justify-content: space-between; }
  button { font: inherit; color: #eee; background: #1d1d21; border: 1px solid #333; border-radius: 8px; padding: 5px 12px; cursor: pointer; }
  button:disabled { opacity: .5; cursor: default; }
  button:focus-visible { outline: 2px solid #8ab4ff; outline-offset: 2px; }
</style>
</head>
<body>
<main>
  <figure>
    <canvas id="view" width="280" height="360" role="img" aria-label="Generated image: a figure on a hill at sunset"></canvas>
    <figcaption><span id="label">figure on a hill at sunset</span><button id="go" type="button">Generate</button></figcaption>
  </figure>
</main>
<script>
(() => {
  const view = document.getElementById('view');
  const btn = document.getElementById('go');
  const ctx = view.getContext('2d');
  const W = 280, H = 360;              // CSS size of the card
  const CELL = 6;                      // halftone grid pitch in CSS px
  const DOT = '#e8e8ec', PAPER = '#141416';
  const T_RESOLVE = 1400, T_HOLD = 500, T_COLOR = 1300; // ms per phase
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Source image. Drawn procedurally so the file runs as-is; swap paintSource()
  //    for drawImage(yourImg, ...) (same-origin or CORS-enabled, because we read pixels).
  const src = document.createElement('canvas');
  const sctx = src.getContext('2d', { willReadFrequently: true });
  function paintSource(seed) {
    src.width = W; src.height = H;
    const hue = [18, 330, 200, 40][seed % 4];
    const sky = sctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `hsl(${hue + 220},45%,20%)`);
    sky.addColorStop(.55, `hsl(${hue},80%,60%)`);
    sky.addColorStop(1, `hsl(${hue + 20},90%,76%)`);
    sctx.fillStyle = sky; sctx.fillRect(0, 0, W, H);
    sctx.fillStyle = `hsl(${hue + 30},100%,88%)`;
    sctx.beginPath(); sctx.arc(W * .68, H * .5, 34, 0, Math.PI * 2); sctx.fill();
    sctx.fillStyle = `hsl(${hue + 180},30%,18%)`;
    sctx.beginPath(); sctx.moveTo(0, H * .7);
    for (let x = 0; x <= W; x += 10) sctx.lineTo(x, H * .7 - Math.sin(x / 40 + seed) * 18 - x * .08);
    sctx.lineTo(W, H); sctx.lineTo(0, H); sctx.fill();
    sctx.fillStyle = '#0d0d10';                        // a standing figure
    sctx.fillRect(W * .32, H * .5, 16, 62);
    sctx.beginPath(); sctx.arc(W * .32 + 8, H * .5 - 9, 10, 0, Math.PI * 2); sctx.fill();
  }

  // 2. Per-cell data: luminance at a given blur level, and a reveal threshold.
  const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  const lum = new Float32Array(cols * rows);
  const thresh = new Float32Array(cols * rows);
  const tiny = document.createElement('canvas');
  const tctx = tiny.getContext('2d', { willReadFrequently: true });
  function sampleLuminance(res) {     // res 0..1: low res = blurry, 1 = one sample per cell
    const w = Math.max(2, Math.round(cols * res)), h = Math.max(2, Math.round(rows * res));
    tiny.width = w; tiny.height = h;
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(src, 0, 0, w, h);
    // upscale back to the cell grid with smoothing so low res reads as blur
    const grid = document.createElement('canvas'); grid.width = cols; grid.height = rows;
    const g = grid.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true; g.drawImage(tiny, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    for (let i = 0; i < cols * rows; i++) {
      const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2];
      lum[i] = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
    }
  }
  function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function makeThresholds() {        // diagonal front from bottom-left plus value noise = ragged edge
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const diag = (x / cols + (1 - y / rows)) / 2;
      const n = (hash(x >> 2, y >> 2) * .6 + hash(x, y) * .4);
      thresh[y * cols + x] = diag * .75 + n * .25;
    }
  }

  // 3. Drawing.
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.width = W * dpr; view.height = H * dpr; ctx.scale(dpr, dpr);
  function draw(reveal, jitter) {    // reveal 0..1 colour progress
    ctx.drawImage(src, 0, 0, W, H);  // full-colour image underneath
    ctx.fillStyle = PAPER;
    const dots = new Path2D();
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (reveal > 0 && thresh[i] < reveal) continue;   // this cell is revealed
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      let l = lum[i];
      if (jitter) l = Math.min(1, Math.max(0, l + (hash(x + jitter, y) - .5) * .25));
      const r = Math.sqrt(l) * CELL * .55;
      if (r > .3) { dots.moveTo(x * CELL + CELL / 2 + r, y * CELL + CELL / 2); dots.arc(x * CELL + CELL / 2, y * CELL + CELL / 2, r, 0, Math.PI * 2); }
    }
    ctx.fillStyle = DOT; ctx.fill(dots);
  }

  // 4. Timeline: blurry noise resolves into a sharp halftone, holds, then colour floods in.
  let seed = 1, raf = 0;
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  function run() {
    cancelAnimationFrame(raf);
    paintSource(seed++); makeThresholds();
    btn.disabled = true;
    if (reduce) { sampleLuminance(1); draw(1); btn.disabled = false; return; }
    const t0 = performance.now(); let lastRes = -1;
    const frame = now => {
      const t = now - t0;
      if (t < T_RESOLVE) {
        const p = ease(t / T_RESOLVE);
        const res = .06 + p * .94;
        if (Math.abs(res - lastRes) > .02) { sampleLuminance(res); lastRes = res; }
        draw(0, Math.floor(t / 80) * (1 - p) + 1);
      } else if (t < T_RESOLVE + T_HOLD) {
        if (lastRes !== 1) { sampleLuminance(1); lastRes = 1; }
        draw(0, 0);
      } else if (t < T_RESOLVE + T_HOLD + T_COLOR) {
        draw(ease((t - T_RESOLVE - T_HOLD) / T_COLOR) * 1.02);
      } else { draw(1.1); btn.disabled = false; return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }
  btn.addEventListener('click', run);
  run();
})();
</script>
</body>
</html>
```

## Parameters to tune

- `CELL`: grid pitch in CSS px. 5 to 8 reads as print; below 4 it turns into noise and costs more.
- Dot radius factor (`0.55`): above 0.6 neighbouring dots merge in highlights, which looks like a coarser screen.
- `DOT` and `PAPER`: dot and paper colours. Dark paper with light dots matches the original; swap them for a newspaper look.
- `T_RESOLVE`, `T_HOLD`, `T_COLOR`: phase lengths in ms. In a real generator, hold the resolve phase until the image has loaded, then run the colour phase.
- The blur floor (`.06 + p * .94`): a lower start makes the first frames softer.
- The threshold mix (`diag * .75 + n * .25`): more noise gives a grainier, more scattered front; `x >> 2` sets the size of the noise blocks.

## Accessibility and reduced motion

- With `prefers-reduced-motion: reduce` the card skips the animation and shows the finished colour image straight away.
- The canvas has `role="img"` and an `aria-label`; update the label with the image's description when you swap images.
- The Generate button is a real `<button>`, disabled while the animation runs, with a visible focus ring.

## Performance notes

- About 2,800 cells at 280 x 360. Luminance is resampled only when the blur level changes by more than 2%, so most frames are one `drawImage`, a set of `fillRect` calls and one `fill()`.
- The canvas backing store is capped at 2x device pixel ratio.
- The animation loop stops when the reveal finishes; nothing runs while the card is idle.

## Source

- Original post: https://x.com/stoicdesignn/status/2131431017319989717 (stoic, @stoicdesignn).
- This guide is an independent reimplementation from the video. It does not use the original code, which was not published.
