---
title: Wipe the mist off a field of flowers
slug: mist-wipe-reveal
summary: A full-screen layer of soft coloured mist that the pointer wipes away to show a scene of flowers underneath, with the cleared streaks slowly drifting shut again.
pieces: D1211-W2
sources: https://x.com/rathniley/status/2131004447937667332, https://haze.nrly.fun/
credit: Idea and look by Nathan Riley (@rathniley), "Floral Haze", a WebGL experiment. No source code was linked; this guide is an independent reimplementation in Canvas 2D written from the video and the live page, not the original code.
requires: Canvas 2D and requestAnimationFrame (all current browsers). The depth blur on far flowers uses the canvas `filter` property; where a browser lacks it, the flowers draw sharp and everything still works. No libraries.
---

# Wipe the mist off a field of flowers

## What it looks like

The whole screen is a pale pink-to-lilac haze with flowers only faintly showing through. Move the pointer across it and the haze clears in a soft trail, like wiping a fogged window, so lilies, daisies and blossoms underneath come into colour. Near flowers are sharp and far ones are soft, which gives the scene depth. Stop wiping and the trail fogs over again within a few seconds. A Next scene button swaps to a new palette and arrangement (lilac, then warm orange) and fogs the screen again.

## When to use it

Landing pages, portfolio intros, campaign or product-launch pages where discovering the picture is the point: a reveal of a hero image, a seasonal page, an "about" scene. Keep the important content outside the mist, since the mist hides it by design.

## How it works

- Two stacked canvases. The bottom one is the scene: a gradient and about 46 procedural flowers (radial-gradient ellipses as petals around a round centre), drawn once per resize or scene change. Far flowers get a small `filter: blur()` and lower alpha.
- The top one is the mist. It is a small grid of densities (a `Float32Array`, one cell per 4 CSS px), written with `putImageData` onto a canvas at a quarter of the screen size; CSS scales it up with bilinear smoothing, which keeps every edge soft without a blur pass. Each cell's colour comes from the mist gradient for its row and its alpha is the density.
- A wipe lowers the density of cells within a round brush with a smooth falloff. Pointer moves are interpolated along the segment so fast strokes leave a continuous trail.
- While any cell is below full, a `requestAnimationFrame` loop adds a little density back to every cell and redraws. The loop stops by itself when the mist is full again.
- The mist canvas overhangs the viewport by 24 px so the soft brush never shows a hard border at the screen edge.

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
<title>Mist wipe reveal</title>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #ead9e6; font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .stage { position: fixed; inset: 0; }
  .stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  /* the mist overhangs the edges a little so a soft brush never shows a hard border */
  .stage #mist { inset: -24px; width: calc(100% + 48px); height: calc(100% + 48px); }
  #mist { cursor: crosshair; touch-action: none; opacity: .95; }
  .ui { position: fixed; left: 20px; bottom: 20px; display: flex; gap: 10px; align-items: center; color: var(--ink, #4a3550); }
  .ui h1 { font-size: 15px; font-weight: 600; margin: 0 8px 0 0; letter-spacing: .02em; }
  .ui button { font: inherit; color: inherit; border: 1px solid currentColor; background: rgba(255,255,255,.35); border-radius: 999px; padding: 6px 14px; cursor: pointer; }
  .ui button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
</style>
</head>
<body>
<div class="stage">
  <canvas id="flowers" aria-hidden="true"></canvas>
  <canvas id="mist" role="img" aria-label="A field of flowers behind mist. Drag across the mist to wipe it away; it slowly drifts back."></canvas>
</div>
<div class="ui">
  <h1>Floral haze</h1>
  <button id="next" type="button">Next scene</button>
  <button id="clear" type="button">Clear mist</button>
</div>
<script>
(() => {
  // Each scene: mist gradient (top, bottom), petal colour pairs, flower centres, ink for the UI.
  const SCENES = [
    { ink: "#4a3550", mist: ["#f1dbe9", "#d9c3e3"], petals: [["#f06aa0", "#ffd1e3"], ["#c58fe0", "#f1dcff"], ["#ffffff", "#f4e6f0"], ["#ff9f6b", "#ffe2cf"]], centre: ["#ffd84d", "#f29a2e"] },
    { ink: "#3f3760", mist: ["#ddd2e8", "#bfb1d0"], petals: [["#6b66de", "#c58fe0"], ["#8c89f0", "#d6a8ea"], ["#a6abf6", "#e6bdf1"]], centre: ["#ecc6f4", "#9c86ee"] },
    { ink: "#5a3420", mist: ["#ffd9c2", "#f3a98a"], petals: [["#ffcf3a", "#fff1b0"], ["#ff6a3d", "#ffc2a6"], ["#e8434f", "#ffb3b8"]], centre: ["#7a3b12", "#c46a1d"] }
  ];
  const BRUSH = 70;          // wipe radius in CSS px
  const REGROW = 0.004;      // mist density added back per frame, about 4 s to close (0 = never returns)
  const FLOWERS = 46;        // flowers per scene
  const STRENGTH = 0.35;     // how much one brush dab clears (0 to 1)
  const MIST_SCALE = 0.25;   // mist grid resolution relative to CSS px; CSS scales it up smoothly
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  const fl = document.getElementById("flowers"), fctx = fl.getContext("2d");
  const mist = document.getElementById("mist"), mctx = mist.getContext("2d");
  let W = 0, H = 0, dpr = 1, scene = 0, seed = 1, raf = 0, last = null;

  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    fl.width = W * dpr; fl.height = H * dpr;
    const b = mist.getBoundingClientRect();
    mist.width = Math.ceil(b.width * MIST_SCALE); mist.height = Math.ceil(b.height * MIST_SCALE);
    sizeMist(); drawFlowers(); fillMist(1);
  }

  function drawFlower(x, y, r, pair, centre, rot) {
    const petals = 5 + Math.floor(rand() * 4);
    fctx.save(); fctx.translate(x, y); fctx.rotate(rot);
    for (let i = 0; i < petals; i++) {
      fctx.save(); fctx.rotate((i / petals) * Math.PI * 2);
      const g = fctx.createRadialGradient(0, -r * 0.2, 0, 0, -r * 0.55, r * 0.75);
      g.addColorStop(0, pair[1]); g.addColorStop(1, pair[0]);
      fctx.fillStyle = g;
      fctx.beginPath(); fctx.ellipse(0, -r * 0.55, r * 0.28, r * 0.6, 0, 0, Math.PI * 2); fctx.fill();
      fctx.restore();
    }
    const c = fctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.22);
    c.addColorStop(0, centre[0]); c.addColorStop(1, centre[1]);
    fctx.fillStyle = c; fctx.beginPath(); fctx.arc(0, 0, r * 0.22, 0, Math.PI * 2); fctx.fill();
    fctx.restore();
  }

  function drawFlowers() {
    const s = SCENES[scene];
    seed = 1 + scene * 7919;
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = fctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, s.mist[0]); bg.addColorStop(1, s.mist[1]);
    fctx.fillStyle = bg; fctx.fillRect(0, 0, W, H);
    const unit = Math.min(W, H);
    for (let i = 0; i < FLOWERS; i++) {
      const depth = rand();                       // 0 far, 1 near
      const r = unit * (0.03 + depth * 0.09);
      // far flowers are softer, near ones sharper: a cheap depth of field
      fctx.filter = "blur(" + ((1 - depth) * 4 * dpr).toFixed(1) + "px)";
      fctx.globalAlpha = 0.55 + depth * 0.45;
      drawFlower(rand() * W, rand() * H, r, s.petals[Math.floor(rand() * s.petals.length)], s.centre, rand() * Math.PI);
    }
    fctx.filter = "none"; fctx.globalAlpha = 1;
    document.documentElement.style.setProperty("--ink", s.ink);
  }

  // The mist is a small grid of densities (0 clear, 1 full). It is drawn with putImageData
  // onto a low-resolution canvas and scaled up by CSS, which keeps every edge soft.
  let field = new Float32Array(0), img = null, gw = 0, gh = 0, top = [0, 0, 0], bot = [0, 0, 0];
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  function sizeMist() {
    gw = mist.width; gh = mist.height;
    field = new Float32Array(gw * gh).fill(1);
    img = mctx.createImageData(gw, gh);
  }

  function fillMist(v) {
    const s = SCENES[scene]; top = hex(s.mist[0]); bot = hex(s.mist[1]);
    field.fill(v); render();
  }

  function render() {
    const d = img.data;
    for (let y = 0; y < gh; y++) {
      const t = y / (gh - 1 || 1);
      const r = top[0] + (bot[0] - top[0]) * t, g = top[1] + (bot[1] - top[1]) * t, b = top[2] + (bot[2] - top[2]) * t;
      for (let x = 0, i = y * gw, o = i * 4; x < gw; x++, i++, o += 4) {
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = field[i] * 255;
      }
    }
    mctx.putImageData(img, 0, 0);
  }

  function wipeAt(x, y) {
    const k = MIST_SCALE, cx = x * k, cy = y * k, r = BRUSH * k;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(gw - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(gh - 1, Math.ceil(cy + r));
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const d = Math.hypot(gx - cx, gy - cy) / r;
      if (d >= 1) continue;
      const fall = 1 - d * d;                                  // soft round brush
      const i = gy * gw + gx; field[i] = Math.max(0, field[i] - STRENGTH * fall * fall);
    }
  }

  function wipeLine(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), step = BRUSH * 0.3;
    const n = Math.max(1, Math.ceil(d / step));
    for (let i = 1; i <= n; i++) wipeAt(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n);
  }

  // One loop does both jobs: it draws fresh wipes and lets the mist drift back.
  // It stops by itself once the mist is full again (or at once under reduced motion).
  function tick() {
    raf = 0;
    let open = false;
    if (!reduce.matches && REGROW > 0) {
      for (let i = 0; i < field.length; i++) if (field[i] < 1) { field[i] = Math.min(1, field[i] + REGROW); open = true; }
    }
    render();
    if (open) raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }

  function point(e) { const b = mist.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  mist.addEventListener("pointerdown", e => { mist.setPointerCapture(e.pointerId); last = point(e); wipeAt(last.x, last.y); wake(); });
  mist.addEventListener("pointermove", e => {
    // a mouse wipes on hover too; touch and pen wipe while pressed
    if (e.pointerType !== "mouse" && !e.buttons) return;
    const p = point(e); if (last) wipeLine(last, p); else wipeAt(p.x, p.y);
    last = p; wake();
  });
  mist.addEventListener("pointerleave", () => { last = null; });
  mist.addEventListener("pointerup", () => { last = null; });

  document.getElementById("next").addEventListener("click", () => { scene = (scene + 1) % SCENES.length; drawFlowers(); fillMist(1); });
  document.getElementById("clear").addEventListener("click", () => { field.fill(0); wake(); });

  addEventListener("resize", resize);
  resize();
})();
</script>
</body>
</html>
```

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| `BRUSH` | `70` | Wipe radius in CSS px. |
| `STRENGTH` | `0.35` | How much one brush dab clears. Lower means several passes, like a cold window. |
| `REGROW` | `0.004` | Density added back per frame (about 4 s to close at 60 fps). `0` keeps wipes open. |
| `MIST_SCALE` | `0.25` | Grid resolution relative to CSS px. Higher gives crisper trails and costs more per frame. |
| `FLOWERS` | `46` | Flowers per scene. |
| `SCENES` | Blush, Lilac, Apricot | Each scene is a mist gradient, petal colour pairs, a centre colour and a UI ink colour. |
| `#mist` opacity | `.95` | How much of the scene glows through before it is wiped. |

## Accessibility and reduced motion

- The mist canvas has `role="img"` and an `aria-label` that says what dragging does; the scene canvas is `aria-hidden`. Next scene and Clear mist are real buttons, so keyboard users can switch scenes and see the whole picture without wiping.
- Nothing moves on its own except the mist drifting back. Under `prefers-reduced-motion: reduce` the mist does not return: wipes stay open until the scene changes.
- With a mouse the mist clears on hover; touch and pen clear while pressed. The mist uses `touch-action: none`, so on a page that scrolls, keep the effect to a section rather than the full viewport.

## Performance notes

The scene canvas is drawn only on resize or scene change. The mist grid at a quarter resolution is about 40,000 cells on a 1000 x 600 screen, so a frame is one pass over a typed array and one `putImageData`, and the loop only runs while some mist is open. Device pixel ratio is capped at 2 for the scene canvas. On very large screens lower `MIST_SCALE` to `0.2`.

## Source

- Post: https://x.com/rathniley/status/2131004447937667332 ("Floral Haze", Nathan Riley)
- Live page: https://haze.nrly.fun/
- No source code was linked with the post. This guide is an independent reimplementation in Canvas 2D; the original is built in WebGL and plays quiet rain.
