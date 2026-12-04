---
title: Frosted "liquid glass" surfaces in three tiers (CSS only)
slug: liquid-glass-surfaces
summary: The glass material used on this site: frosted tiers (blur, tint, highlight), a crisp light line inside the rim, an optional liquid rim lens (an SVG displacement map that pulls the background toward the centre at the edge), a liquid glass tab indicator that stretches, squashes and settles on a spring, and the same liquid motion on filter rows, buttons, cards and the bar that holds the tabs, with fallbacks.
pieces: (site design system)
sources: https://x.tasteful.work/theme.css
credit: The rim model (radial pull toward the centre, its falloff constants, light 1.5x-saturated frost, line inside the rim) follows the GlassCard of Liquid Glass UI by Bilal Abdullah Gürşen, https://github.com/bilalgursen/liquid-glass (MIT), and the tab indicator takes the idea of a glass lens that travels between options and swells while it moves from its tabs. Reimplemented here as an SVG filter and a two-edge spring; no code copied.
requires: backdrop-filter for the frost (all current browsers). The refraction lens needs Chromium (backdrop-filter with an SVG url()); other browsers keep the frost.
---

# Liquid glass surfaces: frost, rim, refraction lens, tab indicator and liquid motion

## What it looks like

Translucent panels (frost) that blur and slightly saturate whatever is behind them, with a 1px inner highlight, a faint diagonal sheen and a soft drop shadow. Three strengths: a barely-there surface, a card, and a floating bar. On top of the frost there are two enhancements: a crisp light line just inside the edge, brighter toward a light direction that follows the pointer a little, and (Chromium only) a liquid rim: in a band about 10px wide at the edge the glass looks toward its centre, so whatever lies further in pools and stretches along the edge, slightly brighter, while the face stays a light, calm frost.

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
    --glass-specular: linear-gradient(165deg, rgba(255,255,255,.06) 0%, rgba(255,255,255,.015) 34%, transparent 62%);
    --glass-outline: rgba(0, 0, 0, 0.45);
    --glass-blur-1: 8px;   --glass-bg-1: rgba(14, 14, 14, 0.62); --glass-shadow-1: 0 1px 0 rgba(255,255,255,.04);
    --glass-blur-2: 8px;   --glass-bg-2: rgba(20, 20, 22, 0.68); --glass-shadow-2: 0 0 0 1px var(--glass-outline), 0 16px 36px rgba(0,0,0,.30), 0 26px 56px rgba(0,0,0,.22);
    --glass-blur-3: 10px;  --glass-bg-3: rgba(18, 18, 20, 0.62); --glass-shadow-3: 0 0 0 1px var(--glass-outline), 0 12px 32px rgba(0,0,0,.36), 0 24px 56px rgba(0,0,0,.24);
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
    :root { --glass-blur-1: 6px; --glass-blur-2: 8px; --glass-blur-3: 10px;
            --glass-bg-1: rgba(14,14,14,.72); --glass-bg-2: rgba(20,20,22,.72); --glass-bg-3: rgba(18,18,20,.66); }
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
    <section class="card glass-2"><strong>Tier 2: card</strong><p>Blur 8px, saturate 140%, inner highlight.</p><button class="solid">Solid action</button></section>
    <section class="card glass-2"><strong>Another card</strong><p>Text must keep at least 4.5:1 contrast over the brightest part of the background.</p></section>
  </div>
</body>
</html>
```

## R2 corners (optional, Chromium 139+)

A circular corner (R1) meets the straight edge at the circle's tangent, so the curvature jumps from zero to 1/radius there. A continuous-curvature corner (R2, the "smooth corners" of Apple and Figma) eases in. In CSS that is `corner-shape` next to `border-radius`; the border, shadow, outline, background clip and `backdrop-filter` all follow it.

```css
:root { --r-card: 20px; --corner: round; }
@supports (corner-shape: superellipse(1.8)) {
  :root { --r-card: 24px; --corner: superellipse(1.8); }   /* exponent 2^1.8, about 3.5: between a circle (2) and a squircle (4) */
}
.bar, .card { border-radius: var(--r-card); corner-shape: var(--corner); }
.bar::before, .card::after { border-radius: inherit; corner-shape: inherit; }   /* corner-shape is not inherited by default */
button.solid { border-radius: 999px; }                    /* capsules stay circular: leave corner-shape alone */
```

A superellipse corner reads smaller than a circle of the same radius, so raise the radius about 20% (20 to 24) and keep the concentric rule on the new numbers (inner radius = outer radius minus padding). Browsers without `corner-shape` keep the circular corner at the base value. The lens map in step 2 follows the shape: its edge distance uses the same exponent in the corner squares, so the bent band hugs the curve.

## Step 2: the rim line and the liquid rim lens (Chromium, optional)

Add this CSS, then the script before `</body>` in the file above. The CSS draws the light line inside the rim on every browser. The script (Chromium only) draws a displacement map on a canvas at each card's own size and corner radius, wraps it in an SVG filter and applies it with `backdrop-filter: url(#id) blur(1px) saturate(150%)`.

How the map works: each point within the rim band looks toward the card's centre by up to 6.5% of the viewport per axis, and the pull falls off as `(1 - depth / (0.7 x half the short side))^12`, so it is strong in the outer few pixels and gone about 10px in. Content further in is pulled out to the edge, which is what reads as a thick liquid edge. The filter then lifts dim pixels with a gamma (0.72: dark textures behind the glass come up, black stays black) and brightens the bent band only, by `x(1 + 0.6k)` where k is the falloff, carried in the map's blue channel. A tint over the face keeps text readable.

```html
<style>
  .glass-2, .glass-3 { position: relative; --glass-light: 160deg; }
  /* light line just inside the rim, brighter toward the light and its echo; the angle follows the pointer */
  .glass-2::after, .glass-3::after {
    content: ""; position: absolute; inset: -1px; padding: 1px; border-radius: inherit; pointer-events: none;
    background: linear-gradient(var(--glass-light), rgba(255,255,255,.42) 0%, rgba(255,255,255,.24) 38%, rgba(255,255,255,.24) 62%, rgba(255,255,255,.42) 100%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); opacity: .85;
  }
  .is-lensed {
    background: var(--glass-specular), rgba(20, 20, 22, 0.68);
    -webkit-backdrop-filter: var(--lens) blur(1px) saturate(150%);
            backdrop-filter: var(--lens) blur(1px) saturate(150%);
  }
  @media (prefers-reduced-transparency: reduce) { .glass-2::after, .glass-3::after { display: none; } .is-lensed { backdrop-filter: none; -webkit-backdrop-filter: none; background: var(--card); } }
</style>
<script>
(function () {
  var ok = /Chrome\/\d+/.test(navigator.userAgent) && !/Edge?\//.test(navigator.userAgent) &&
    !matchMedia("(pointer: coarse)").matches && !matchMedia("(prefers-reduced-transparency: reduce)").matches && innerWidth > 640;
  var PULL = 0.065, BAND = 0.7, CURVE = 12, RIM_GAIN = 0.6, LIFT = 0.72, NS = "http://www.w3.org/2000/svg", n = 0;
  // pointer light (all browsers, fine pointers, not reduced motion)
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && matchMedia("(pointer: fine)").matches) {
    addEventListener("pointermove", function (e) {
      document.documentElement.style.setProperty("--glass-light", Math.round(140 + e.clientX / innerWidth * 30 + e.clientY / innerHeight * 10) + "deg");
    }, { passive: true });
  }
  if (!ok) return;
  var svg = document.createElementNS(NS, "svg"); svg.setAttribute("width", 0); svg.setAttribute("height", 0);
  svg.style.cssText = "position:absolute"; var defs = document.createElementNS(NS, "defs"); svg.appendChild(defs); document.body.appendChild(svg);
  // red/green = shift toward the centre (128 = none, full range = S px); blue = rim weight k
  function map(w, h, r, e2) {                                   // e2: the corners' superellipse exponent (2 = circle)
    var px0 = Math.round(PULL * Math.min(innerWidth, 1600)), py0 = Math.round(PULL * Math.min(innerHeight, 1600)), S = Math.max(1, px0, py0);
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var g = c.getContext("2d", { willReadFrequently: true }), im = g.createImageData(w, h), d = im.data, hx = w / 2, hy = h / 2, rr = Math.min(r, hx, hy), band = BAND * Math.min(hx, hy);
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
      var x = i + .5 - hx, y = j + .5 - hy, qx = Math.abs(x) - (hx - rr), qy = Math.abs(y) - (hy - rr);
      var ox = Math.max(qx, 0), oy = Math.max(qy, 0), sx = 0, sy = 0, k = 0;
      var depth = e2 !== 2 && qx > 0 && qy > 0 ? -(Math.pow(Math.pow(qx / rr, e2) + Math.pow(qy / rr, e2), 1 / e2) - 1) * rr   // R2 corner
        : -(Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - rr);
      if (depth < band) {
        k = Math.pow(1 - Math.max(depth, 0) / band, CURVE);
        var e = Math.min(1, Math.max(0, (depth + .5) / 2)); k *= e * e * (3 - 2 * e);   // clean outermost 2px
        var len = Math.hypot(x, y) || 1;
        sx = Math.max(-.8 * Math.abs(x), Math.min(.8 * Math.abs(x), -x / len * k * px0));  // never past the centre
        sy = Math.max(-.8 * Math.abs(y), Math.min(.8 * Math.abs(y), -y / len * k * py0));
      }
      var o = (j * w + i) * 4; d[o] = 127.5 + 127.5 * sx / S; d[o + 1] = 127.5 + 127.5 * sy / S; d[o + 2] = 255 * k; d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); return { uri: c.toDataURL(), S: S };
  }
  function lens(el) {
    var w = el.offsetWidth, h = el.offsetHeight, id = "lens" + (++n);   // layout size: a transform (a stretching pill) must not change the map
    var cs = /superellipse\(\s*(-?[\d.]+)/.exec(getComputedStyle(el).cornerShape || "");   // "superellipse(k)" has exponent 2^k
    var m = map(w, h, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, cs ? Math.pow(2, parseFloat(cs[1])) : 2), fn = "";
    ["R", "G", "B"].forEach(function (ch) { fn += '<feFunc' + ch + ' type="gamma" amplitude="1" exponent="' + LIFT + '" offset="0"/>'; });
    var f = document.createElementNS(NS, "filter"); f.id = id; f.setAttribute("filterUnits", "userSpaceOnUse");
    f.setAttribute("x", 0); f.setAttribute("y", 0); f.setAttribute("width", w); f.setAttribute("height", h); f.setAttribute("color-interpolation-filters", "sRGB");
    f.innerHTML = '<feImage href="' + m.uri + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="map"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="map" scale="' + 2 * m.S + '" xChannelSelector="R" yChannelSelector="G" result="bent"/>' +
      '<feComponentTransfer in="bent" result="lift">' + fn + '</feComponentTransfer>' +
      '<feColorMatrix in="map" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 ' + RIM_GAIN + ' 0 0" result="rim"/>' +
      '<feComposite in="lift" in2="rim" operator="arithmetic" k1="1" k2="1" k3="0" k4="0"/>';
    defs.appendChild(f); el.style.setProperty("--lens", "url(#" + id + ")"); el.classList.add("is-lensed");
  }
  addEventListener("load", function () { document.querySelectorAll(".glass-2, .glass-3, .tab-pill").forEach(lens); });   // .tab-pill: see step 3
})();
</script>
```

The site's own version is `public/glass.js`: it also caches filters per size, radius and viewport bucket, re-draws on resize, lenses only the 6 elements nearest the viewport, and steps down if the field renderer drops its quality.

Why pull toward the centre: the displaced sample always lands inside the element, so the edge never reads transparent or wraps, and the pull can be large (tens of pixels) without artefacts. Why the steep falloff: the bend stays in the rim, so text on the face is never displaced. If your background is fine-grained (dots, noise), keep the lens blur at about 1px or the texture averages out and there is nothing to bend; over large shapes 3px reads well.

Credit: this rim model follows the GlassCard of Liquid Glass UI by Bilal Abdullah Gürşen (https://github.com/bilalgursen/liquid-glass, MIT), which draws it in WebGL2. The code above is an independent SVG version.

## Step 3: a liquid glass tab indicator

One glass pill sits behind the selected tab. On a switch it glides to the new tab as a liquid: its left and right edges are two separate springs, the edge in the direction of travel is stiff and leads, the other is softer and follows, so the pill stretches while it travels; when the leading edge arrives the pill squashes a little and settles with a soft overshoot. A press squishes it. Only `transform` moves (translate and scale), so there is no layout work, and the lens map is not redrawn per frame: it is built for the pill's resting size and the stretch scales it.

Three rules make it work:

1. **Do not put the bar's glass on the bar itself.** An element with `backdrop-filter` is a backdrop root, so a glass pill inside it can only see the bar, never the page behind. Put the bar's glass on a `::before` layer (`z-index: -1`) and the pill becomes a second glass over the first. This is the one place glass sits on glass.
2. **The pill follows `aria-selected`.** One MutationObserver, so clicks, arrow keys, hash routes, back/forward and the first paint all take the same path. The first placement has no animation (the pill is `visibility: hidden` until it is placed).
3. **Reduced motion: it jumps.** No stretch, no press.

Add this to the file from step 1 and 2 (CSS in the `<style>`, markup in the `<body>`, the script after the step 2 script):

```html
<style>
  :root { --glass-line: rgba(255,255,255,.42); --glass-line-far: rgba(255,255,255,.24); }
  .tabbar { position: sticky; top: 8px; z-index: 10; display: flex; padding: 4px; margin-top: 8px; border-radius: 22px;
    border: 1px solid var(--glass-border); --glass-light: 160deg;
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow-3); }
  /* the bar's glass lives on ::before so the pill, inside the bar, is not in a backdrop root */
  .tabbar::before { content: ""; position: absolute; inset: -1px; z-index: -1; border-radius: inherit; pointer-events: none;
    background: var(--glass-specular), var(--glass-bg-3);
    -webkit-backdrop-filter: blur(var(--glass-blur-3)) saturate(var(--glass-saturate)); backdrop-filter: blur(var(--glass-blur-3)) saturate(var(--glass-saturate)); }
  .tabs { position: relative; display: flex; flex: 1; }
  .tab { position: relative; z-index: 1; flex: 1 1 0; min-height: 40px; padding: 0 16px; border: 0; border-radius: 18px; background: transparent;
    color: #9a9aa2; font: 600 15px system-ui, sans-serif; cursor: pointer; transition: color .18s; }
  .tab:hover { color: #fff; }
  .tab[aria-selected="true"] { color: #fff; }
  .tab:focus-visible { outline: 2px solid rgba(255,255,255,.78); outline-offset: -2px; }
  .tab-pill { position: absolute; left: 0; top: 0; z-index: 0; pointer-events: none; visibility: hidden; transform-origin: 0 50%; border-radius: 18px;
    background: linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.03)), rgba(255,255,255,.02);
    -webkit-backdrop-filter: blur(2px) saturate(150%) brightness(1.08); backdrop-filter: blur(2px) saturate(150%) brightness(1.08);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.26), inset 0 -8px 12px -10px rgba(0,0,0,.42), 0 0 0 1px var(--glass-outline), 0 6px 16px rgba(0,0,0,.34); }
  .tab-pill.is-placed { visibility: visible; }
  .tab-pill::after { content: ""; position: absolute; inset: -1px; padding: 1px; border-radius: inherit; pointer-events: none; opacity: .9;
    background: linear-gradient(var(--glass-light), var(--glass-line) 0%, var(--glass-line-far) 38%, var(--glass-line-far) 62%, var(--glass-line) 100%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
  .is-lensed.tab-pill { -webkit-backdrop-filter: var(--lens) blur(1px) saturate(150%) brightness(1.08); backdrop-filter: var(--lens) blur(1px) saturate(150%) brightness(1.08); }
  @media (prefers-reduced-transparency: reduce) {
    .tabbar::before { display: none; } .tabbar { background: var(--card); }
    .tab-pill, .is-lensed.tab-pill { -webkit-backdrop-filter: none; backdrop-filter: none; background: rgba(255,255,255,.12); box-shadow: none; } .tab-pill::after { display: none; }
  }
</style>

<nav class="tabbar" aria-label="Sections">
  <div class="tabs" role="tablist">
    <button class="tab" role="tab" aria-selected="true" tabindex="0">Reports</button>
    <button class="tab" role="tab" aria-selected="false" tabindex="-1">Library</button>
    <button class="tab" role="tab" aria-selected="false" tabindex="-1">Liked</button>
  </div>
</nav>

<script>
(function () {
  var tabs = document.querySelector('[role="tablist"]'), reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var pill = document.createElement("span"); pill.className = "tab-pill"; pill.setAttribute("aria-hidden", "true"); tabs.insertBefore(pill, tabs.firstChild);
  var ZL = 0.64, ZT = 0.82, WL = 4.6 / (ZL * 0.52), WT = WL * 0.6, MAXS = 1.55;   // leading edge: stiff; trailing: softer; settles in ~520ms
  var L = { x: 0, v: 0 }, R = { x: 0, v: 0 }, Q = { x: 0, v: 0 }, P = { x: 0, v: 0 };   // edges, arrival squash, press
  var g = { l: 0, r: 0 }, base = 1, dir = 1, raf = 0, last = 0, placed = false, arrived = true, press = 0, sel = null, land = 0, home = 0;
  function spring(s, t, w, z, dt) {                    // analytic damped spring
    var d = s.x - t, e, c, n;
    if (z >= 0.9995) { var b = s.v + w * d; e = Math.exp(-w * dt); s.x = t + (d + b * dt) * e; s.v = (s.v - w * b * dt) * e; }
    else { var wd = w * Math.sqrt(1 - z * z), zo = z * w, k = (s.v + zo * d) / wd; e = Math.exp(-zo * dt); c = Math.cos(wd * dt); n = Math.sin(wd * dt);
      s.x = t + e * (d * c + k * n); s.v = e * ((k * wd - zo * d) * c - (zo * k + d * wd) * n); }
  }
  function paint() {
    var w = Math.max(1, R.x - L.x), st = w / base, sx = st, sy = 1 - 0.22 * Math.max(0, st - 1);   // thins as it elongates
    var q = Math.max(-1.2, Math.min(1.2, Q.x)); sx *= 1 + 0.05 * q; sy *= 1 - 0.10 * q;            // squash on arrival
    var p = Math.max(-0.2, Math.min(1.2, P.x)); sx *= 1 - 0.035 * p; sy *= 1 - 0.09 * p;           // press
    pill.style.transform = "translate3d(" + (L.x + w * 0.035 * p / 2).toFixed(2) + "px,0,0) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
  }
  function measure(b) { g.l = b.offsetLeft; g.r = g.l + b.offsetWidth; pill.style.width = b.offsetWidth + "px"; pill.style.height = b.offsetHeight + "px"; pill.style.top = b.offsetTop + "px"; base = b.offsetWidth; }
  function snap() { cancelAnimationFrame(raf); raf = 0; L.x = g.l; R.x = g.r; L.v = R.v = Q.x = Q.v = P.x = P.v = 0; paint(); pill.classList.add("is-placed"); placed = true; arrived = true; }
  function frame(t) {
    var dt = Math.min(0.034, (t - last) / 1000 || 0.016); last = t;
    var lead = dir > 0 ? R : L, trail = dir > 0 ? L : R, lg = dir > 0 ? g.r : g.l, tg = dir > 0 ? g.l : g.r, prev = Math.sign(lead.x - lg);
    // the ending: once the leading edge has landed the trailing edge closes in stiffly (critically damped); once the overshoot has turned round
    // the leading edge is critically damped too (a monotonic glide, not a long sub-pixel crawl). Eased in over 120ms: no kink in the velocity.
    var homing = arrived && (lead.x - lg) * lead.v <= 0;
    land = arrived ? Math.min(.12, land + dt) : 0; home = homing ? Math.min(.12, home + dt) : 0;
    var kl = land / .12, kh = home / .12;
    for (var i = 0, n = Math.ceil(dt / 0.008), h = dt / n; i < n; i++) { spring(lead, lg, WL * (1 + .4 * kh), ZL + (1 - ZL) * kh, h); spring(trail, tg, WT + (WL - WT) * kl, ZT + (1 - ZT) * kl, h); spring(Q, 0, 22, 0.5, h); spring(P, press, 4.6 / (0.7 * 0.16), 0.7, h); }
    var v = Math.abs(lead.v), w = R.x - L.x; if (w > base * MAXS) { if (dir > 0) L.x += w - base * MAXS; else R.x -= w - base * MAXS; }
    if (!arrived && prev && Math.sign(lead.x - lg) !== prev) { arrived = true; Q.v += Math.min(60, v / base * 10); }
    paint();
    if (Math.abs(L.x - g.l) < .1 && Math.abs(R.x - g.r) < .1 && Math.abs(L.v) + Math.abs(R.v) < 4 && Math.abs(Q.x) < .004 && Math.abs(Q.v) < .05 && Math.abs(P.x - press) < .004 && Math.abs(P.v) < .05) { L.x = g.l; R.x = g.r; Q.x = 0; P.x = press; paint(); raf = 0; return; }
    raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function go(b) {
    if (!b || b === sel) return; sel = b; measure(b);
    if (!placed || reduce.matches) return snap();                              // first paint and reduced motion: no animation
    dir = (g.l + g.r) / 2 >= (L.x + R.x) / 2 ? 1 : -1; arrived = false; land = home = 0; run();
  }
  var cur = function () { return tabs.querySelector('[aria-selected="true"]'); };
  new MutationObserver(function () { go(cur()); }).observe(tabs, { attributes: true, attributeFilter: ["aria-selected"], subtree: true });
  tabs.addEventListener("click", function (e) {
    var b = e.target.closest(".tab"); if (!b) return;
    tabs.querySelectorAll(".tab").forEach(function (t) { var on = t === b; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; });   // your own switching goes here
  });
  tabs.addEventListener("pointerdown", function (e) { if (!reduce.matches && placed && e.target.closest(".tab")) { press = 1; run(); } });
  addEventListener("pointerup", function () { press = 0; if (placed && !reduce.matches) run(); });
  tabs.addEventListener("keydown", function (e) {                              // arrows, Home, End
    var all = [].slice.call(tabs.querySelectorAll(".tab")), i = all.indexOf(document.activeElement), k = e.key;
    if (i < 0 || !/^(ArrowLeft|ArrowRight|Home|End)$/.test(k)) return; e.preventDefault();
    var j = k === "Home" ? 0 : k === "End" ? all.length - 1 : (i + (k === "ArrowRight" ? 1 : -1) + all.length) % all.length; all[j].focus(); all[j].click();
  });
  new ResizeObserver(function () { if (placed) { sel = null; var b = cur(); sel = b; measure(b); snap(); } }).observe(tabs);   // resize: jump
  var b0 = cur(); if (b0) { sel = b0; measure(b0); snap(); }
})();
</script>
```

The site's own version is in `public/liquid.js` (step 4): the same model, with the settle times read from the `--dur-tab` and `--dur-tab-press` tokens, the overshoot kept inside the bar, a click handler that starts the move before a view transition begins, and a hook (`window.__ddTabs`) the tests use to step the spring by hand.

Lens notes: give the pill the step 2 treatment by leaving `.tab-pill` in the selector (the script above does). `glass.js` builds the map for the pill's resting size from its layout size (`offsetWidth`), so the stretch, squash and press transforms never ask for a new map, and a resize costs one small map (about 2 ms). The map is stretched with the pill, so the rim band is a little wider along the direction of travel while it moves, which reads as the glass thinning.

Feel, by number: leading edge settles in `--dur-tab` (520ms) with a damping ratio of 0.64 (about 7% overshoot), trailing edge at 0.6x the stiffness with a ratio of 0.82 (the ending below changes both), the pill is never more than 1.55x its width while it travels, loses 22% of its height per unit of stretch, squashes by up to 10% of its height on arrival and by 9% of its height (3.5% of its width) while pressed. Over an adjacent tab it stretches to about 1.4x; over two tabs it reaches the cap.

The ending is its own spring. Once the leading edge has landed, the trailing edge closes in at the same stiffness with a damping ratio of 1 (no sag below the resting width), and once the overshoot has turned back the leading edge is critically damped at 1.4x stiffness, both eased in over 120ms so the velocity has no kink. A slow, under-damped trailing edge and a ringing squash spring were what made the last half second look jagged: a sub-pixel crawl and several tiny height reversals. Rest is declared at 0.1px and 2px/s, which is as exact as a pixel can show.

## Step 4: liquid groups, button press and a bouncy container

The same liquid, used more widely. Any row of options with a selected state (a filter row, a segmented control) gets one pill that travels between options the way the tab pill does. Standalone buttons squish when pressed and spring back a little past rest when released, and swell slightly under a mouse. The bar that holds the tabs breathes about its centre as the pill sets off: it expands a little, contracts past rest and settles, the same on both sides. Cards lift on a spring.

Four rules keep it tasteful:

1. **Everything moves with `transform`.** No layout work, no layout shift, and glass maps (step 2) are never redrawn: they come from layout size.
2. **Small numbers.** The bar expands at most about 1.8% of its width and flattens 2.5%, with no shift left or right; buttons squish to 96% x 90% and overshoot about 2% on release; cards overshoot about 6%.
3. **The selected state is the attribute.** The group pill follows `aria-pressed`, so code that resets a filter moves the pill too. Keyboard users get the same squish on Enter and Space.
4. **Reduced motion: nothing bounces.** Pills jump, buttons and the bar stay still, cards do not lift.

Filter pills stay frosted (no lens): keep the lens for the few large surfaces (step 2 caps it at 6). Add this to the file from steps 1 to 3 (CSS in the `<style>`, markup in the `<body>`, the script after the step 3 script):

```html
<style>
  .seg { position: relative; display: inline-flex; flex-wrap: wrap; gap: 6px; margin: 16px 0 8px; }
  .seg button, .press { min-height: 32px; padding: 0 14px; border: 1px solid rgba(255,255,255,.10); border-radius: 999px; background: transparent;
    color: #9a9aa2; font: 500 14px system-ui, sans-serif; cursor: pointer; transition: color .12s, border-color .12s; }
  .seg button { position: relative; z-index: 1; }
  .seg button[aria-pressed="true"] { color: #fff; border-color: transparent; }
  .press { color: #e4e4e7; font-weight: 600; }
  .seg button:focus-visible, .press:focus-visible { outline: 2px solid rgba(255,255,255,.78); outline-offset: 2px; }
  .lq-pill { position: absolute; left: 0; top: 0; z-index: 0; pointer-events: none; visibility: hidden; transform-origin: 0 50%; border-radius: 999px;
    background: linear-gradient(180deg, rgba(255,255,255,.08), rgba(255,255,255,0)), rgba(255,255,255,.10);
    -webkit-backdrop-filter: blur(2px) saturate(140%); backdrop-filter: blur(2px) saturate(140%);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.16), 0 0 0 1px rgba(0,0,0,.35), 0 4px 12px rgba(0,0,0,.28); }
  .lq-pill.is-placed { visibility: visible; }
  /* cards: a spring easing with about 6% overshoot, sampled into linear(); older engines get ease-out */
  :root { --ease-spring: cubic-bezier(.22, 1, .36, 1); }
  @supports (transition-timing-function: linear(0, 1)) {
    :root { --ease-spring: linear(0, 0.0202, 0.0732, 0.149, 0.2393, 0.3369, 0.4365, 0.5335, 0.6251, 0.7088, 0.7835, 0.8484, 0.9034, 0.9488, 0.9851, 1.0132, 1.034, 1.0484, 1.0575, 1.0621, 1.0633, 1.0617, 1.0581, 1.0532, 1.0474, 1.0412, 1.0349, 1.0288, 1.023, 1.0178, 1.0131, 1.0091, 1.0057, 1.0029, 1.0007, 0.999, 1); }
  }
  .card.glass-2 { transition: transform .56s var(--ease-spring); }
  @media (hover: hover) and (pointer: fine) { .card.glass-2:hover { transform: translateY(-3px); } }
  .card.glass-2:active { transform: scale(.985); transition-duration: .12s; }
  @media (prefers-reduced-motion: reduce) { .card.glass-2:hover, .card.glass-2:active { transform: none; } }
</style>

<div class="seg" role="group" aria-label="Type" data-liquid-group>
  <button type="button" aria-pressed="true">All</button>
  <button type="button" aria-pressed="false">Daily</button>
  <button type="button" aria-pressed="false">Weekly</button>
  <button type="button" aria-pressed="false">Ad hoc</button>
</div>
<button class="press" type="button">Load more</button>

<script>
(function () {
  var reduce = matchMedia("(prefers-reduced-motion: reduce)"), fine = matchMedia("(hover: hover) and (pointer: fine)");
  function spring(s, t, w, z, dt) {                    // analytic damped spring (as in step 3), including the critically damped case
    var d = s.x - t, e, c, n;
    if (z >= 0.9995) { var b = s.v + w * d; e = Math.exp(-w * dt); s.x = t + (d + b * dt) * e; s.v = (s.v - w * b * dt) * e; }
    else { var wd = w * Math.sqrt(1 - z * z), zo = z * w, k = (s.v + zo * d) / wd; e = Math.exp(-zo * dt); c = Math.cos(wd * dt); n = Math.sin(wd * dt);
      s.x = t + e * (d * c + k * n); s.v = e * ((k * wd - zo * d) * c - (zo * k + d * wd) * n); }
  }
  function still(s, t, eps) { return Math.abs(s.x - t) < eps && Math.abs(s.v) < eps * 12; }
  var live = new Set(), raf = 0, last = 0;             // one frame loop for everything that moves
  function frame(t) {
    var dt = Math.min(0.034, (t - last) / 1000 || 0.016); last = t;
    var n = Math.ceil(dt / 0.008), h = dt / n;
    live.forEach(function (a) { if (a.step(n, h)) live.delete(a); });
    raf = live.size ? requestAnimationFrame(frame) : 0;
  }
  function wake(a) { live.add(a); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  // 1. a liquid group: one pill behind the option with aria-pressed="true"
  function group(box) {
    var pill = document.createElement("span"); pill.className = "lq-pill"; pill.setAttribute("aria-hidden", "true"); box.insertBefore(pill, box.firstChild);
    var WL = 4.6 / (0.64 * 0.52), L = { x: 0, v: 0 }, R = { x: 0, v: 0 }, Y = { x: 0, v: 0 }, Q = { x: 0, v: 0 }, P = { x: 0, v: 0 };
    var g = { l: 0, r: 0, w: 0, top: 0 }, base = 1, dir = 1, placed = false, arrived = true, press = 0, sel = null, a = {}, land = 0, home = 0;
    var cur = function () { return box.querySelector('button[aria-pressed="true"]'); };
    function measure(b) { g.l = b.offsetLeft; g.w = b.offsetWidth; g.r = g.l + g.w; g.top = b.offsetTop; }
    function size() { pill.style.width = g.w + "px"; pill.style.height = sel.offsetHeight + "px"; base = g.w; }
    function paint() {
      var w = Math.max(1, R.x - L.x), st = w / Math.max(base, g.w), sx = w / base, sy = 1 - 0.22 * Math.max(0, st - 1);   // widths differ: stretch vs the wider end
      var q = Math.max(-1.2, Math.min(1.2, Q.x)), p = Math.max(-0.2, Math.min(1.2, P.x));
      sx *= (1 + 0.05 * q) * (1 - 0.035 * p); sy *= (1 - 0.10 * q) * (1 - 0.09 * p);
      pill.style.transform = "translate3d(" + (L.x + w * 0.035 * p / 2).toFixed(2) + "px," + Y.x.toFixed(2) + "px,0) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
    }
    function snap() { live.delete(a); L.x = g.l; R.x = g.r; Y.x = g.top; L.v = R.v = Y.v = Q.x = Q.v = P.x = P.v = 0; size(); paint(); placed = g.w > 0; pill.classList.toggle("is-placed", placed); arrived = true; }
    a.step = function (n, h) {
      var lead = dir > 0 ? R : L, trail = dir > 0 ? L : R, lg = dir > 0 ? g.r : g.l, tg = dir > 0 ? g.l : g.r, prev = Math.sign(lead.x - lg);
      var dt = n * h, homing = arrived && (lead.x - lg) * lead.v <= 0;                      // the ending, as in step 3
      land = arrived ? Math.min(.12, land + dt) : 0; home = homing ? Math.min(.12, home + dt) : 0;
      var kl = land / .12, kh = home / .12;
      for (var i = 0; i < n; i++) { spring(lead, lg, WL * (1 + .4 * kh), 0.64 + 0.36 * kh, h); spring(trail, tg, WL * (0.6 + 0.4 * kl), 0.82 + 0.18 * kl, h); spring(Y, g.top, WL, 0.8, h); spring(Q, 0, 22, 0.5, h); spring(P, press, 4.6 / (0.7 * 0.16), 0.7, h); }
      var v = Math.abs(lead.v), w = R.x - L.x, max = Math.max(base, g.w) * 1.55;
      if (w > max) { if (dir > 0) L.x += w - max; else R.x -= w - max; }
      if (!arrived && prev && Math.sign(lead.x - lg) !== prev) { arrived = true; Q.v += Math.min(60, v / base * 10); }
      paint();
      var rest = Math.abs(L.x - g.l) < .1 && Math.abs(R.x - g.r) < .1 && Math.abs(L.v) + Math.abs(R.v) < 4 && Math.abs(Y.x - g.top) < .1 && still(Q, 0, .004) && still(P, press, .004);
      if (rest) { L.x = g.l; R.x = g.r; Y.x = g.top; Q.x = 0; P.x = press; size(); paint(); }
      return rest;
    };
    function go(b) {
      if (!b || b === sel) return; sel = b; measure(b);
      if (!placed || reduce.matches) return snap();
      dir = (g.l + g.r) / 2 >= (L.x + R.x) / 2 ? 1 : -1; arrived = false; land = home = 0; wake(a);
    }
    new MutationObserver(function () { go(cur()); }).observe(box, { attributes: true, attributeFilter: ["aria-pressed"], subtree: true });
    box.addEventListener("click", function (e) {                                  // your own filtering goes here
      var b = e.target.closest("button"); if (!b) return;
      box.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
    });
    box.addEventListener("pointerdown", function (e) { if (!reduce.matches && placed && e.target.closest("button")) { press = 1; wake(a); } });
    addEventListener("pointerup", function () { if (press) { press = 0; wake(a); } });
    new ResizeObserver(function () { var b = cur(); if (b) { sel = b; measure(b); snap(); } }).observe(box);   // resize, or a hidden row shown: jump
    sel = cur(); if (sel) { measure(sel); snap(); }
  }
  document.querySelectorAll("[data-liquid-group]").forEach(group);

  // 2. press squish, spring release and an elastic hover for standalone buttons
  var presses = new WeakMap(), down = null;
  function presser(el) {
    var P = { x: 0, v: 0 }, H = { x: 0, v: 0 }, a = { el: el, p: 0, h: 0 };
    a.step = function (n, h) {
      for (var i = 0; i < n; i++) { spring(P, a.p, a.p ? 41 : 26, a.p ? 0.7 : 0.36, h); spring(H, a.h, 16, 0.42, h); }   // release: zeta .36 springs past rest
      var rest = still(P, a.p, .002) && still(H, a.h, .002), s = 1 + 0.03 * H.x;
      el.style.transform = rest && !a.p && !a.h ? "" : "scale(" + (s * (1 - 0.04 * P.x)).toFixed(4) + "," + (s * (1 - 0.10 * P.x)).toFixed(4) + ")";
      return rest;
    };
    a.set = function (k, v) { if (a[k] !== v) { a[k] = v; wake(a); } };
    return a;
  }
  function find(t) {
    var el = !reduce.matches && t.closest && t.closest(".press"); if (!el) return null;
    if (!presses.has(el)) presses.set(el, presser(el)); return presses.get(el);
  }
  document.addEventListener("pointerdown", function (e) { var a = find(e.target); if (a) { down = a; a.set("p", 1); } });
  addEventListener("pointerup", function () { if (down) { down.set("p", 0); down = null; } });
  addEventListener("pointercancel", function () { if (down) { down.set("p", 0); down = null; } });
  document.addEventListener("keydown", function (e) {                          // the same squish from the keyboard
    var a = (e.key === "Enter" || e.key === " ") && !e.repeat && find(e.target); if (!a) return;
    a.set("p", 1); setTimeout(function () { a.set("p", 0); }, 90);
  });
  document.addEventListener("pointerover", function (e) { var a = e.pointerType === "mouse" && fine.matches && find(e.target); if (a) a.set("h", 1); });
  document.addEventListener("pointerout", function (e) { var a = e.target.closest && presses.get(e.target.closest(".press")); if (a && !(e.relatedTarget && a.el.contains(e.relatedTarget))) a.set("h", 0); });

  // 3. the bar breathes about its centre as the tab pill sets off: expands, contracts past rest, settles (scale only, no shift)
  var bar = document.querySelector(".tabbar"), tabs = bar && bar.querySelector('[role="tablist"]');
  if (tabs) {
    var B = { x: 0, v: 0 }, S = { x: 0, v: 0 }, b = {};
    b.step = function (n, h) {
      for (var i = 0; i < n; i++) { spring(B, 0, 15, 0.5, h); spring(S, 0, 20, 0.4, h); }
      var rest = still(B, 0, .002) && still(S, 0, .002), e = B.x;                // e > 0 expanded (wider, flatter), e < 0 contracted past rest
      bar.style.transform = rest ? "" : "scale(" + ((1 + 0.018 * e) * (1 + 0.009 * S.x)).toFixed(4) + "," + ((1 - 0.025 * e) * (1 - 0.03 * S.x)).toFixed(4) + ")";   // centre origin: symmetric
      bar.style.willChange = rest ? "" : "transform";                           // only while it moves
      return rest;
    };
    tabs.addEventListener("click", function (e) {
      var to = e.target.closest('[role="tab"]'), from = tabs.querySelector('[aria-selected="true"]');
      if (!to || !from || to === from || reduce.matches) return;
      var d = to.offsetLeft - from.offsetLeft, share = Math.min(1, Math.max(0.35, Math.abs(d) / (tabs.clientWidth / 2)));
      B.v += 24 * share; wake(b);
      setTimeout(function () { S.v += 0.8; wake(b); }, 160);                     // a small squash about when the pill lands
    }, true);
  }
})();
</script>
```

The site's own version is `public/liquid.js`: one module for the tab pill (lensed, step 3), every filter row (marked `data-liquid-group="aria-pressed"`), the press on hearts, Repo and guide links, Load more, Back and the sign-in pill, and the top bar's breathing, which it drives from the tab pill's own motion (the landing squash fires when the pill's leading edge actually arrives). Cards use the CSS above, and their entrance (rise 14px from 97% scale) uses the same spring easing.

Feel, by number: bar spring stiffness 15/s with a damping ratio of 0.5 (about 16% swing back past rest for a free spring, settles in about 0.7s), a kick of 24/s at a jump across half the bar or more (35% minimum), centre origin, 1.8% wider and 2.5% flatter at the peak of the expansion and the same amounts the other way at the contraction; landing squash 3% of its height, also symmetric. Buttons: press settles in 160ms (ratio 0.7), release springs back at 26/s with a ratio of 0.36, hover swells 3% (ratio 0.42). Cards: spring easing with a 0.66 damping ratio, 6% overshoot, over 560ms.

## Parameters to tune

| Token | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | --- | --- |
| blur | 8px | 8px | 10px |
| tint | `rgba(14,14,14,.62)` | `rgba(20,20,22,.68)` | `rgba(18,18,20,.62)` |
| shadow | hairline | `0 16px 36px` + `0 26px 56px` | `0 12px 32px` + `0 24px 56px` |
| coarse or small screen | 6px / .72 | 8px / .72 | 10px / .66 |

Lens (Chromium, fine pointer): pull 6.5% of the viewport per axis (viewport capped at 1600px), band 0.7 of half the short side, falloff exponent 12, gamma lift 0.72, rim brightening 0.6, blur 1px, saturate 150%, same tints as the frost, at most 6 elements at once. Rim line: .42 toward the light and its echo, .24 between, plus a 1px dark outline outside.

All tiers use `saturate(140%)` for the frost, a 1px inner highlight (`inset 0 1px 0`) and the same specular gradient.

## Accessibility and reduced motion

- Check contrast against the brightest part of whatever sits behind the glass, not the average. This site holds body text at 7:1 and small labels at 4.5:1 or better.
- Measured on this site's dim field with the lens on (95th percentile of sampled pixels behind cards and the bar, at 1400, 1000 and 820px wide): body text 15:1 or better, muted text 5.9:1 or better, labels 5.2:1 or better. The field shows through the lens face, so the site lifts its label colour from `#8b8b94` to `#96969e` on lens glass; with the frost alone the original colour holds 5.0:1.
- The lens is off for coarse pointers, small screens and reduced transparency, and on non-Chromium browsers. `prefers-reduced-transparency: reduce` falls back to a solid card. `prefers-reduced-motion: reduce` caps blur at 8px.
- Motion (steps 3 and 4) is transform only, so it never shifts layout or moves focus rings out of place; keyboard users get the same press squish; `prefers-reduced-motion: reduce` turns every spring off (pills jump, nothing bounces or lifts).

## Performance notes

The lens adds a displacement pass, a gamma and a composite per lensed element each time the backdrop changes. In software rendering (an upper bound) scrolling over the animated field measured about 100 ms per frame with the lens on 5 elements against 83 ms for frost alone and 67 ms with no backdrop filter, which is why the site caps it at 6 and skips touch devices. Each map is drawn once per size (about 5 ms) and cached. `backdrop-filter` re-filters every frame the backdrop changes. Over an animated canvas, cost grows with glass area, blur radius and stacking. Keep blur moderate, never animate the blur itself, never stack glass on glass, and avoid full-screen glass.

## Source

- Design system rules for this site: docs/design-system.md in the site repository
- Stylesheet: https://x.tasteful.work/theme.css
- Rim model: Liquid Glass UI by Bilal Abdullah Gürşen, https://github.com/bilalgursen/liquid-glass (MIT)
