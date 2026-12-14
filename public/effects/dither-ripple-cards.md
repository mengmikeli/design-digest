---
title: Dither ripple cards
slug: dither-ripple-cards
summary: A row of tall image cards where the artwork under the cursor switches to a two-tone ordered dither, and rings of the same dither ripple outward from the pointer and fade, so the cards feel like they react to touch.
pieces: D1215-W2
sources: https://x.com/atom63_/status/2132403476537942332, https://atom63.io
credit: Logofolio section by You Zhang (@atom63_) on atom63.io. No source code was linked; this guide is an independent reimplementation in HTML, CSS and canvas JavaScript written from the video, not the original code.
requires: Canvas 2D and requestAnimationFrame (all current browsers). No libraries, no images.
---

# Dither ripple cards

## What it looks like

A horizontal row of tall rounded cards, each holding a piece of artwork with a mark in the middle (logos and identities on the original site). When the cursor moves over a card, the area around it turns into a coarse two-tone dither, like a 1-bit print of the same image. As the pointer keeps moving, thin rings of dither spread out from it and fade, a ripple across the picture. Leave the card and it settles back to the smooth artwork.

## When to use it

A portfolio grid, a logo wall or a gallery row where you want hover to feel tactile without moving the layout. It suits work with strong colour and a simple central mark, where the dithered version still reads.

## How it works

- Each card is a `<canvas>` drawn at low resolution: one canvas pixel per dither cell (`CELL` CSS px), scaled up by CSS with `image-rendering: pixelated` so the cells stay crisp.
- The base artwork is drawn once and kept as `ImageData`. In the demo it is a gradient with a few soft blobs and a glyph; swap in `drawImage` for real artwork.
- On every frame, each cell gets a mask value `m` from 0 to 1: a steady spot of radius `RADIUS` around the cursor, plus each live ripple, a gaussian ring whose radius grows at `RING_SPEED` and whose strength falls off over `RING_LIFE` seconds.
- Where `m > 0.5`, the cell is replaced by its dithered version: its luminance is compared with a 4x4 Bayer threshold matrix and drawn as either an ink colour (a darkened end of the card's gradient) or a paper colour (a lightened end). Elsewhere the original pixel shows.
- Pointer moves add a new ripple at most every 120 ms. The animation loop runs only while the pointer is inside or ripples are alive, so idle cards cost nothing.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html` and serve it (or open it), then move the mouse across the cards:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dither ripple cards</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0d0d0e; font: 14px/1.4 system-ui, sans-serif; color: #e8e8e8; }
  .row { display: flex; gap: 12px; padding: 24px; overflow-x: auto; }
  .card { margin: 0; width: 132px; }
  .card canvas { display: block; width: 132px; height: 220px; border-radius: 10px; cursor: crosshair; image-rendering: pixelated; }
  .card figcaption { margin-top: 8px; font-weight: 600; }
  .card small { display: block; color: #8a8a8a; font-weight: 400; }
</style>
</head>
<body>
<div class="row">
  <figure class="card"><canvas data-c1="#ff8a3d" data-c2="#3a120a" data-mark="✱"></canvas><figcaption>Ancher<small>2026</small></figcaption></figure>
  <figure class="card"><canvas data-c1="#d9561c" data-c2="#2b0d05" data-mark="✚"></canvas><figcaption>Eazo<small>2026</small></figcaption></figure>
  <figure class="card"><canvas data-c1="#9aa0a6" data-c2="#0b0b0c" data-mark="◆"></canvas><figcaption>Mono<small>2025</small></figcaption></figure>
  <figure class="card"><canvas data-c1="#8fc3ff" data-c2="#1d4f9c" data-mark="❋"></canvas><figcaption>Holo<small>2025</small></figcaption></figure>
  <figure class="card"><canvas data-c1="#2a7cff" data-c2="#03205e" data-mark="◇"></canvas><figcaption>Nexa<small>2025</small></figcaption></figure>
</div>
<script>
// Dither ripple: a 4x4 Bayer ordered dither that ripples out from the cursor over each card.
const CELL = 3;            // screen pixels per dither cell
const RADIUS = 46;         // radius of the steady dithered spot under the cursor (CSS px)
const RING_SPEED = 140;    // ripple ring speed (CSS px per second)
const RING_WIDTH = 16;     // ripple ring thickness (CSS px)
const RING_LIFE = 0.9;     // seconds a ripple lives
const BAYER = [0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5].map(v => (v + 0.5) / 16);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hex(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }

function makeCard(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const gw = Math.ceil(w / CELL), gh = Math.ceil(h / CELL);
  canvas.width = gw; canvas.height = gh;             // draw at cell resolution, CSS scales it up
  const ctx = canvas.getContext('2d');
  // 1. Base art: a soft gradient "photo" plus a white mark. Swap in drawImage(img, ...) for real artwork.
  const g = ctx.createLinearGradient(0, 0, gw * 0.6, gh);
  g.addColorStop(0, canvas.dataset.c1); g.addColorStop(1, canvas.dataset.c2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, gw, gh);
  for (let i = 0; i < 5; i++) {                     // a few blurred blobs for texture
    ctx.fillStyle = 'rgba(255,255,255,' + (0.05 + Math.random() * 0.08) + ')';
    ctx.beginPath(); ctx.arc(Math.random() * gw, Math.random() * gh, 6 + Math.random() * 16, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.round(gw * 0.3) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(canvas.dataset.mark, gw / 2, gh / 2);
  const base = ctx.getImageData(0, 0, gw, gh);
  const out = ctx.createImageData(gw, gh);
  const ink = hex(canvas.dataset.c2).map(v => v * 0.35), paper = hex(canvas.dataset.c1).map(v => Math.min(255, v * 1.15 + 30));
  const state = { x: -999, y: -999, inside: false, ripples: [], raf: 0 };

  function render(now) {
    const t = now / 1000;
    state.ripples = state.ripples.filter(r => t - r.t < RING_LIFE);
    const s = base.data, d = out.data;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = (y * gw + x) * 4;
      const px = x * CELL, py = y * CELL;
      let m = 0;                                     // 0 = original pixel, 1 = fully dithered
      if (state.inside) { const dist = Math.hypot(px - state.x, py - state.y); m = Math.max(m, 1 - Math.max(0, dist - RADIUS) / 18); }
      for (const r of state.ripples) {
        const age = t - r.t, ring = age * RING_SPEED, dist = Math.hypot(px - r.x, py - r.y);
        const k = Math.exp(-((dist - ring) / RING_WIDTH) ** 2) * (1 - age / RING_LIFE);
        m = Math.max(m, k);
      }
      const lum = (0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2]) / 255;
      const on = lum > BAYER[(y & 3) * 4 + (x & 3)];
      const tgt = on ? paper : ink;
      if (m > 0.5) { d[i] = tgt[0]; d[i + 1] = tgt[1]; d[i + 2] = tgt[2]; }
      else { d[i] = s[i]; d[i + 1] = s[i + 1]; d[i + 2] = s[i + 2]; }
      d[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    state.raf = (state.inside || state.ripples.length) ? requestAnimationFrame(render) : 0;
  }
  const kick = () => { if (!state.raf) state.raf = requestAnimationFrame(render); };
  let last = 0;
  canvas.addEventListener('pointermove', e => {
    const b = canvas.getBoundingClientRect();
    state.x = e.clientX - b.left; state.y = e.clientY - b.top; state.inside = true;
    const now = performance.now() / 1000;
    if (!reduceMotion && now - last > 0.12) { state.ripples.push({ x: state.x, y: state.y, t: now }); last = now; }
    kick();
  });
  canvas.addEventListener('pointerenter', e => { if (!reduceMotion) { const b = canvas.getBoundingClientRect(); state.ripples.push({ x: e.clientX - b.left, y: e.clientY - b.top, t: performance.now() / 1000 }); } });
  canvas.addEventListener('pointerleave', () => { state.inside = false; kick(); });
  render(performance.now());
  return { canvas, state };
}
const cards = [...document.querySelectorAll('.card canvas')].map(makeCard);
window.__ditherCards = cards; // handy for testing
<\/script>
</body>
</html>
```

## Parameters to tune

- `CELL`: dither cell size in CSS px. 2 is fine-grained, 4 to 5 reads as chunky pixel art.
- `RADIUS`: size of the steady dithered spot under the cursor. Set it to 0 for ripples only.
- `RING_SPEED`, `RING_WIDTH`, `RING_LIFE`: how fast, how thick and how long each ripple ring travels.
- The 120 ms throttle in `pointermove`: lower it for denser ripples, raise it for calmer ones.
- `ink` and `paper`: the two dither colours. Use a fixed pair (for example near-black and off-white) for a uniform 1-bit look across all cards.
- `BAYER`: swap the 4x4 matrix for an 8x8 one for a finer pattern, or for a blue-noise texture for a grainier look.

## Accessibility and reduced motion

- With `prefers-reduced-motion: reduce`, no ripples are spawned; only the steady dithered spot follows the cursor.
- The effect is decorative. Keep the card's title and year as real text below the canvas, and give a canvas that carries meaningful artwork an `aria-label` or a visually hidden caption.
- Touch screens have no hover; the cards simply show the artwork. If you want a tap response, call the same ripple push on `pointerdown`.

## Performance notes

- Work is proportional to cells, not screen pixels: a 132 x 220 card at `CELL = 3` is about 3,200 cells per frame.
- Only the hovered card animates; others sit idle until the pointer arrives.
- For large cards or many visible at once, move the per-cell loop into a fragment shader (WebGL) with the same mask and Bayer threshold.

## Source

- Original: You Zhang (@atom63_), logofolio section on https://atom63.io, shown in https://x.com/atom63_/status/2132403476537942332
- This guide is an independent reimplementation; it is not the original code.
