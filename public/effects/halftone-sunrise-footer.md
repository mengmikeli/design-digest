---
title: Halftone sunrise footer
slug: halftone-sunrise-footer
summary: A dark site footer whose bottom edge is a scene drawn in halftone dots on one canvas; when the footer scrolls into view an envelope flap opens and an amber sun rises out of it, glowing over a faint wordmark.
pieces: D1214-W1
sources: https://x.com/piotr_wittchen/status/2132197091061436577, https://zoramail.app
credit: Footer by Piotr Wittchen (@piotr_wittchen) for the zora mail app site. No source code was linked; this guide is an independent reimplementation in HTML, CSS and canvas JavaScript written from the video, not the original code.
requires: Canvas 2D, IntersectionObserver, ResizeObserver and requestAnimationFrame (all current browsers). No libraries, no images.
---

# Halftone sunrise footer

## What it looks like

A dark footer with ordinary link columns. Under them, cropped by the bottom edge of the page, sits a large wordmark in faint grey dots with an envelope in front of it, also drawn in dots. When the footer scrolls into view the envelope flap swings up and open, and a warm amber sun rises out of the pocket until about half of it shows above the envelope, with a soft halo of smaller amber dots around it. Everything is one dot grid: each dot's size comes from how bright the scene is at that spot, so the picture reads like a halftone print. Scroll away and back and it plays again.

## When to use it

A product whose name or icon carries a small story (dawn, a sunrise, mail). It works as a quiet reward at the end of a landing page, where the footer becomes the app icon coming alive. Keep the scene simple: two or three shapes and one warm accent colour.

## How it works

- One `<canvas>` under the link columns. On every frame the script walks a grid of cells (`CELL` px apart) and, for each cell, asks "how bright is the scene here?" from plain geometry: a circle for the sun, a gaussian falloff for its glow, a rectangle and two triangles for the envelope body, pocket and flap.
- The wordmark is rasterised once to an offscreen canvas; its alpha channel is sampled per dot to give the faint letters.
- The dot radius is `CELL / 2 * sqrt(value)`, so area tracks brightness like a real halftone screen. Sun and glow dots use the accent colour; the rest use a warm grey.
- A single `progress` value (0 to 1) drives the animation: the flap opens over the first 40 %, the sun rises over the last 70 %, both with an ease-out curve.
- An `IntersectionObserver` starts the animation when the canvas is 40 % visible and resets it when it leaves, so it replays.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html`, open it and scroll to the bottom:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Halftone sunrise footer</title>
<style>
  :root { --bg: #0e0e10; --ink: #d9d6cf; --muted: #8a8780; --sun: 255 178 74; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink);
         font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  .page { min-height: 120vh; display: grid; place-items: center; color: var(--muted); }
  .footer { position: relative; overflow: hidden; border-top: 1px solid #222; }
  .footer-cols { position: relative; z-index: 1; display: grid; gap: 24px;
                 grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
                 max-width: 1040px; margin: 0 auto; padding: 48px 24px 0; font-size: 13px; }
  .footer-cols h4 { margin: 0 0 10px; font-size: 13px; color: var(--ink); }
  .footer-cols a { display: block; color: var(--muted); text-decoration: none; padding: 3px 0; }
  .footer-cols a:hover, .footer-cols a:focus-visible { color: var(--ink); }
  /* The scene: one canvas of dots under the link columns. */
  .scene { display: block; width: 100%; height: 380px; }
</style>
</head>
<body>
<main class="page"><p>Scroll down to the footer.</p></main>

<footer class="footer">
  <div class="footer-cols">
    <div><h4>dawn</h4><a href="#">Email, without the noise.</a></div>
    <div><h4>Product</h4><a href="#">Features</a><a href="#">Pricing</a><a href="#">Changelog</a></div>
    <div><h4>Compare</h4><a href="#">Alternatives</a><a href="#">Migration</a></div>
    <div><h4>Resources</h4><a href="#">Privacy</a><a href="#">Terms</a><a href="#">Contact</a></div>
  </div>
  <canvas class="scene" role="img" aria-label="An envelope opens and a sun rises out of it, drawn in halftone dots behind the word dawn"></canvas>
</footer>

<script>
(() => {
  const canvas = document.querySelector('.scene');
  const ctx = canvas.getContext('2d');
  const WORD = 'dawn';          // wordmark drawn behind the envelope
  const CELL = 6;               // dot grid spacing in CSS px
  const DURATION = 2600;        // ms for the flap + sunrise
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const sun = getComputedStyle(document.documentElement).getPropertyValue('--sun').trim().split(/\s+/).map(Number);

  let W = 0, H = 0, dpr = 1, wordMask = null, progress = 0, start = null, running = false, visible = false;

  // Rasterise the wordmark once into an alpha mask we can sample per dot.
  function buildWordMask() {
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const o = off.getContext('2d');
    o.fillStyle = '#fff';
    o.textAlign = 'center'; o.textBaseline = 'alphabetic';
    o.font = `800 ${Math.round(H * 0.62)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    o.fillText(WORD, W / 2, H * 0.98);
    wordMask = o.getImageData(0, 0, W, H).data;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(canvas.clientWidth); H = Math.round(canvas.clientHeight);
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildWordMask();
    draw();
  }

  const ease = t => 1 - Math.pow(1 - t, 3);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  // Point-in-triangle test (barycentric sign method).
  function inTri(px, py, ax, ay, bx, by, cx, cy) {
    const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
    const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
    const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
    const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(neg && pos);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const flap = ease(clamp(progress / 0.4));          // 0..1 flap opens first
    const rise = ease(clamp((progress - 0.3) / 0.7));  // then the sun rises

    // Envelope geometry, anchored to the bottom centre.
    const ew = Math.min(W * 0.34, 340), eh = ew * 0.62;
    const ex = W / 2 - ew / 2, ey = H - eh * 0.72;     // body top-left (bottom is cropped)
    const tipClosed = ey + eh * 0.55, tipOpen = ey - eh * 0.55;
    const tipY = tipClosed + (tipOpen - tipClosed) * flap;

    // Sun: starts inside the envelope, rises above the opened flap.
    const r = ew * 0.2;
    const sx = W / 2, sy = ey + eh * 0.6 - rise * eh * 0.7;

    for (let y = CELL / 2; y < H; y += CELL) {
      for (let x = CELL / 2; x < W; x += CELL) {
        let v = 0, warm = 0;
        // Wordmark: faint dots.
        const i = ((y | 0) * W + (x | 0)) * 4 + 3;
        if (wordMask[i] > 128) v = 0.28;
        // Sun disc and glow (only where it is not hidden behind the envelope front).
        const d = Math.hypot(x - sx, y - sy);
        const insideBody = x > ex && x < ex + ew && y > ey;
        const disc = d < r ? 1 : 0;
        const glow = rise * Math.exp(-Math.pow((d - r) / (r * 0.7), 2)) * (d >= r ? 0.45 : 0);
        if (!insideBody) { v = Math.max(v, disc * (0.55 + 0.45 * rise), glow); if (disc || glow > 0.04) warm = 1; }
        // Envelope body front: mid-grey dots, edges a little brighter.
        if (insideBody) {
          const edge = Math.min(x - ex, ex + ew - x, y - ey) < CELL * 1.5;
          v = Math.max(v * 0.4, edge ? 0.5 : 0.22); warm = 0;
          // Inner V of the pocket.
          if (inTri(x, y, ex, ey, ex + ew, ey, W / 2, ey + eh * 0.5)) v = 0.32;
        }
        // Flap: a triangle hinged on the top edge of the body.
        if (inTri(x, y, ex, ey, ex + ew, ey, W / 2, tipY)) {
          if (!(tipY < ey && disc && !insideBody && rise > 0.25)) { v = Math.max(v, 0.4); warm = 0; }
        }
        if (v <= 0.02) continue;
        const rad = (CELL / 2) * Math.sqrt(v);
        ctx.fillStyle = warm ? `rgb(${sun[0]} ${sun[1]} ${sun[2]} / ${0.35 + 0.65 * v})` : `rgb(217 214 207 / ${0.25 + 0.55 * v})`;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function tick(t) {
    if (start === null) start = t;
    progress = clamp((t - start) / DURATION);
    draw();
    if (progress < 1 && visible) requestAnimationFrame(tick); else running = false;
  }

  function play() {
    if (reduce.matches) { progress = 1; draw(); return; }
    if (running) return;
    running = true; start = performance.now() - progress * DURATION;
    requestAnimationFrame(tick);
  }

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) play();
    else if (!reduce.matches) { progress = 0; start = null; draw(); } // replay next time
  }, { threshold: 0.4 }).observe(canvas);

  new ResizeObserver(resize).observe(canvas);
  resize();
})();
</script>
</body>
</html>
```

## Parameters to tune

- `CELL`: dot spacing. 5 to 8 px reads as halftone; below 4 px it starts to look like a plain image and costs more per frame.
- `DURATION`: length of the flap + sunrise in ms.
- `WORD`: the wordmark behind the envelope; the font size is 62 % of the canvas height.
- `--sun` in `:root`: the accent colour as space-separated RGB.
- In `draw()`: `r = ew * 0.2` (sun size), the `sy` line (how high the sun ends), and the `0.7` / `0.45` in the glow line (halo width and strength).
- `.scene { height }`: how much of the scene shows under the columns.

## Accessibility and reduced motion

- The canvas has `role="img"` and an `aria-label` describing the scene; the link columns stay real, focusable links above it.
- With `prefers-reduced-motion: reduce` the scene is drawn once in its final state (flap open, sun up) with no animation.
- The scene is decorative and sits below the links, so keyboard and screen-reader users lose nothing if it never plays.

## Performance notes

- The loop only runs while the canvas is on screen and only for `DURATION`; after that the canvas is static.
- Cost is one small arc per visible cell per frame (about 8,000 dots at 1200 × 380 with `CELL = 6`). For very wide screens raise `CELL`, or cache the static wordmark and envelope dots in an offscreen canvas and redraw only the sun area.
- The canvas is capped at 2× device pixel ratio.

## Source

- Original: https://x.com/piotr_wittchen/status/2132197091061436577, the footer of the zora site (https://zoramail.app) by Piotr Wittchen (@piotr_wittchen). The post describes it as canvas and halftone dots with no images or video.
- This guide is an independent reimplementation from the video. It does not use the original code, which was not published. The wordmark here is placeholder text.
