---
title: Frosted "liquid glass" surfaces in three tiers (CSS only)
slug: liquid-glass-surfaces
summary: The glass material used on this site: frosted tiers (blur, tint, highlight) plus an optional refraction lens (SVG displacement map) and a pointer-lit specular rim, with fallbacks.
pieces: (site design system)
sources: https://x.tasteful.work/theme.css
credit: Original to this site; no external source.
requires: backdrop-filter for the frost (all current browsers). The refraction lens needs Chromium (backdrop-filter with an SVG url()); other browsers keep the frost.
---

# Liquid glass surfaces: frost, rim and refraction lens

## What it looks like

Translucent panels (frost) that blur and slightly saturate whatever is behind them, with a 1px inner highlight on the top edge and a faint diagonal sheen. Three strengths: a barely-there surface, a card, and a floating bar. On top of the frost there are two enhancements: a 1px specular rim whose light direction follows the pointer a little, and (Chromium only) a refraction lens that bends the background in the outer 30px of the card, like the edge of a thick glass pane.

## When to use it

Containers over a moving or textured background: top bars, cards, sheets. Not for buttons or primary actions (keep those solid), not for panels inside other glass panels, and not for full-screen panels.

## Prerequisites

The frost and rim are CSS only (the rim angle moves with a few lines of JS). The lens needs the script in step 2 below. The effect needs something interesting behind the glass (an image, gradient or animated canvas).

## Implementation

Save as `index.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Glass tiers</title>
<style>
  :root {
    --card: rgba(14, 14, 14, 0.82);              /* solid fallback */
    --line: rgba(255, 255, 255, 0.10);
    --glass-saturate: 140%;
    --glass-border: rgba(255, 255, 255, 0.12);
    --glass-highlight: rgba(255, 255, 255, 0.20);
    --glass-highlight-soft: rgba(255, 255, 255, 0.08);
    --glass-specular: linear-gradient(165deg, rgba(255,255,255,.07) 0%, rgba(255,255,255,.02) 34%, transparent 62%);
    --glass-blur-1: 8px;   --glass-bg-1: rgba(14, 14, 14, 0.62); --glass-shadow-1: 0 1px 0 rgba(255,255,255,.04);
    --glass-blur-2: 18px;  --glass-bg-2: rgba(14, 14, 14, 0.52); --glass-shadow-2: 0 8px 28px rgba(0,0,0,.28);
    --glass-blur-3: 24px;  --glass-bg-3: rgba(12, 12, 12, 0.44); --glass-shadow-3: 0 10px 36px rgba(0,0,0,.38);
  }
  body {
    margin: 0; min-height: 100vh; color: #fff; font: 15px/1.5 system-ui, sans-serif;
    /* something to blur: replace with your own image or canvas */
    background:
      radial-gradient(circle at 20% 20%, #5c7a9a 0, transparent 40%),
      radial-gradient(circle at 80% 60%, #c9d6e0 0, transparent 35%),
      repeating-linear-gradient(45deg, #111 0 12px, #1b2533 12px 24px);
  }
  .page { width: min(720px, calc(100% - 32px)); margin: 0 auto; padding: 8px 0 64px; }

  /* Tier 1: surface. Tier 2: card. Tier 3: floating chrome. */
  .glass-1 { background: var(--glass-specular), var(--glass-bg-1);
    -webkit-backdrop-filter: blur(var(--glass-blur-1)) saturate(var(--glass-saturate));
            backdrop-filter: blur(var(--glass-blur-1)) saturate(var(--glass-saturate));
    box-shadow: inset 0 1px 0 var(--glass-highlight-soft), var(--glass-shadow-1); }
  .glass-2 { background: var(--glass-specular), var(--glass-bg-2);
    -webkit-backdrop-filter: blur(var(--glass-blur-2)) saturate(var(--glass-saturate));
            backdrop-filter: blur(var(--glass-blur-2)) saturate(var(--glass-saturate));
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow-2); }
  .glass-3 { background: var(--glass-specular), var(--glass-bg-3);
    -webkit-backdrop-filter: blur(var(--glass-blur-3)) saturate(var(--glass-saturate));
            backdrop-filter: blur(var(--glass-blur-3)) saturate(var(--glass-saturate));
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow-3); }
  .glass-1, .glass-2, .glass-3 { border: 1px solid var(--glass-border); }

  .bar { position: sticky; top: 8px; z-index: 10; margin-top: 8px; padding: 12px 16px; border-radius: 22px; }
  .card { margin: 16px 0; padding: 16px 18px; border-radius: 16px; }
  .glass-1.card { border-radius: 16px; }
  .glass-2 .glass-2 { background: var(--card); -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none; } /* no glass on glass */
  button.solid { font: inherit; padding: 6px 14px; border: 0; border-radius: 999px; background: #fff; color: #0a0a0a; font-weight: 600; } /* actions stay solid */

  /* Lighter blur and a more opaque tint on small or touch screens. */
  @media (pointer: coarse), (max-width: 640px) {
    :root { --glass-blur-1: 6px; --glass-blur-2: 12px; --glass-blur-3: 16px;
            --glass-bg-1: rgba(14,14,14,.72); --glass-bg-2: rgba(14,14,14,.66); --glass-bg-3: rgba(12,12,12,.60); }
  }
  /* Reduced motion: cap blur at 8px. */
  @media (prefers-reduced-motion: reduce) {
    :root { --glass-blur-1: 6px; --glass-blur-2: 8px; --glass-blur-3: 8px; --glass-saturate: 120%; }
  }
  /* No backdrop-filter support: the solid card. */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .glass-1, .glass-2, .glass-3 { background: var(--card); box-shadow: none; }
  }
  /* Reduced transparency: solid card, no sheen or shadow. */
  @media (prefers-reduced-transparency: reduce) {
    .glass-1, .glass-2, .glass-3 { background: var(--card); border-color: var(--line);
      -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none; }
  }
</style>
</head>
<body>
  <div class="page">
    <header class="bar glass-3"><strong>Tier 3: floating bar</strong></header>
    <section class="card glass-1"><strong>Tier 1: surface</strong><p>Barely there. Use sparingly.</p></section>
    <section class="card glass-2"><strong>Tier 2: card</strong><p>Blur 18px, saturate 140%, inner highlight.</p><button class="solid">Solid action</button></section>
    <section class="card glass-2"><strong>Another card</strong><p>Text must keep at least 4.5:1 contrast over the brightest part of the background.</p></section>
  </div>
</body>
</html>
```

## Step 2: the refraction lens (Chromium, optional)

Add this CSS, then the script before `</body>` in the file above. It draws a displacement map on a canvas at each card's own size and corner radius, wraps it in an SVG `feDisplacementMap` filter, and applies it with `backdrop-filter: url(#id) blur() saturate() brightness()`. The interior of the card is not displaced; only the outer bezel bends, so text stays crisp.

```html
<style>
  .glass-2, .glass-3 { position: relative; --glass-light: 160deg; }
  /* specular rim over the border; the angle follows the pointer */
  .glass-2::after, .glass-3::after {
    content: ""; position: absolute; inset: -1px; padding: 1px; border-radius: inherit; pointer-events: none;
    background: linear-gradient(var(--glass-light), rgba(255,255,255,.38) 0%, rgba(255,255,255,.09) 28%, rgba(255,255,255,.02) 56%, rgba(255,255,255,.16) 100%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); opacity: .75;
  }
  .is-lensed {
    -webkit-backdrop-filter: var(--lens) blur(8px) saturate(160%) brightness(1.12);
            backdrop-filter: var(--lens) blur(8px) saturate(160%) brightness(1.12);
  }
  @media (prefers-reduced-transparency: reduce) { .glass-2::after, .glass-3::after { display: none; } .is-lensed { backdrop-filter: none; -webkit-backdrop-filter: none; } }
</style>
<script>
(function () {
  var ok = /Chrome\/\d+/.test(navigator.userAgent) && !/Edge?\//.test(navigator.userAgent) &&
    !matchMedia("(pointer: coarse)").matches && !matchMedia("(prefers-reduced-transparency: reduce)").matches && innerWidth > 640;
  var BEZEL = 30, SHIFT = 9, NS = "http://www.w3.org/2000/svg", n = 0;
  // pointer light (all browsers, fine pointers, not reduced motion)
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && matchMedia("(pointer: fine)").matches) {
    addEventListener("pointermove", function (e) {
      document.documentElement.style.setProperty("--glass-light", Math.round(140 + e.clientX / innerWidth * 30 + e.clientY / innerHeight * 10) + "deg");
    }, { passive: true });
  }
  if (!ok) return;
  var svg = document.createElementNS(NS, "svg"); svg.setAttribute("width", 0); svg.setAttribute("height", 0);
  svg.style.cssText = "position:absolute"; var defs = document.createElementNS(NS, "defs"); svg.appendChild(defs); document.body.appendChild(svg);
  function map(w, h, r) {                       // red/green = inward normal * lens profile; 128 = no shift
    var k = .5, W = Math.round(w * k), H = Math.round(h * k), c = document.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d"), im = g.createImageData(W, H), d = im.data, hx = w / 2, hy = h / 2, rr = Math.min(r, hx, hy), bz = Math.min(BEZEL, Math.min(w, h) / 2);
    for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
      var px = (i + .5) / k - hx, py = (j + .5) / k - hy, qx = Math.abs(px) - (hx - rr), qy = Math.abs(py) - (hy - rr);
      var ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy), depth = -(len + Math.min(Math.max(qx, qy), 0) - rr), nx = 0, ny = 0, m = 0;
      if (depth < bz) { if (len > 0) { nx = ox / len; ny = oy / len; } else if (qx > qy) nx = 1; else ny = 1;
        nx *= px < 0 ? 1 : -1; ny *= py < 0 ? 1 : -1; var u = 1 - Math.max(depth, 0) / bz; m = u * u; }
      var o = (j * W + i) * 4; d[o] = 127.5 + 127.5 * m * nx; d[o + 1] = 127.5 + 127.5 * m * ny; d[o + 2] = 128; d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c.toDataURL();
  }
  function lens(el) {
    var b = el.getBoundingClientRect(), w = Math.round(b.width), h = Math.round(b.height), id = "lens" + (++n);
    var f = document.createElementNS(NS, "filter"); f.id = id; f.setAttribute("filterUnits", "userSpaceOnUse");
    f.setAttribute("x", 0); f.setAttribute("y", 0); f.setAttribute("width", w); f.setAttribute("height", h); f.setAttribute("color-interpolation-filters", "sRGB");
    f.innerHTML = '<feImage href="' + map(w, h, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0) + '" x="0" y="0" width="' + w + '" height="' + h +
      '" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="' + SHIFT * 2 + '" xChannelSelector="R" yChannelSelector="G"/>';
    defs.appendChild(f); el.style.setProperty("--lens", "url(#" + id + ")"); el.classList.add("is-lensed");
  }
  addEventListener("load", function () { document.querySelectorAll(".glass-2, .glass-3").forEach(lens); });
})();
</script>
```

The site's own version is `public/glass.js`: it also caches filters per size, re-draws on resize, lenses only the 6 elements nearest the viewport, adds a faint red/green/blue split on the top bar, and steps down if the field renderer drops its quality.

Keep the shift small: the sampled position is `edge distance + shift * profile`, and its slope must stay positive (`2 * SHIFT / BEZEL < 1`; the site uses 0.6) or the rim smears into a bright band.

## Parameters to tune

| Token | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | --- | --- |
| blur | 8px | 18px | 24px |
| tint | `rgba(14,14,14,.62)` | `rgba(14,14,14,.52)` | `rgba(12,12,12,.44)` |
| shadow | hairline | `0 8px 28px` | `0 10px 36px` |
| coarse or small screen | 6px / .72 | 12px / .66 | 16px / .60 |

Lens (Chromium, fine pointer): bezel 30px, max shift 9px, blur 8px (cards) or 10px (bar), saturate 160%, brightness 1.12, at most 6 elements at once.

All tiers use `saturate(140%)`, a 1px inner highlight (`inset 0 1px 0`) and the same specular gradient.

## Accessibility and reduced motion

- Check contrast against the brightest part of whatever sits behind the glass, not the average. This site holds body text at 7:1 and small labels at 4.5:1 or better.
- Measured on this site's dim field: body text 16:1, muted text 6.4:1, labels 4.8:1 at the 95th percentile of sampled pixels behind cards and the bar, with the lens on.
- The lens is off for coarse pointers, small screens and reduced transparency, and on non-Chromium browsers. `prefers-reduced-transparency: reduce` falls back to a solid card. `prefers-reduced-motion: reduce` caps blur at 8px.

## Performance notes

The lens adds a displacement pass per lensed element each time the backdrop changes. In software rendering (an upper bound) scrolling over the animated field measured about 100 ms per frame with 9 lensed elements against 83 ms for frost alone, which is why the site caps it at 6 and skips touch devices. `backdrop-filter` re-filters every frame the backdrop changes. Over an animated canvas, cost grows with glass area, blur radius and stacking. Keep blur moderate, never animate the blur itself, never stack glass on glass, and avoid full-screen glass.

## Source

- Design system rules for this site: docs/design-system.md in the site repository
- Stylesheet: https://x.tasteful.work/theme.css
