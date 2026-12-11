---
title: Bar wave footer
slug: bar-wave-footer
summary: A dark site footer that ends in a row of grey bars, with a few accent bars; the bars near the pointer rise in a soft bulge and turn white, then spring back when the pointer leaves.
pieces: D1212-B2
sources: https://x.com/visualexplr/status/2131491477729534078, https://visualexplorer.app/p/love-me-a-footer-756237
credit: Footer design by Samuel (@samgosah), shared by Visual Explorer. No source code was linked; this guide is an independent reimplementation in HTML, CSS and a little JavaScript written from the video, not the original code.
requires: CSS custom properties and transforms, Pointer Events and requestAnimationFrame (all current browsers). No libraries.
---

# Bar wave footer

## What it looks like

A plain dark footer: logo, a short line, link columns and a copyright row. Under it, across the full width, sits a skyline of thin grey bars with every ninth bar in the accent colour. Move the pointer over the footer and the bars around it rise in a smooth bump that follows the pointer left and right; the lifted bars brighten towards white. Leave the footer and the bars settle back to their resting skyline with a slight spring.

## When to use it

Product and studio sites that want one quiet moment of play at the very end of the page. It suits brands with a data, audio or analytics flavour, since the bars read as a chart or an equaliser. Keep the links above the bars so the effect never gets in the way of navigation.

## How it works

- The bars are plain `<span>`s in a flex row; their count follows the footer width (about one per 14 px). Each one has a resting height from two slow sine waves plus a little noise.
- Height and colour are CSS custom properties (`--s` for `scaleY`, `--l` for lightness), so each frame only writes two properties per bar and never touches layout.
- On `pointermove` over the footer, each bar's target height is its rest height plus a raised-cosine bump based on its distance from the pointer. On `pointerleave` the targets return to rest.
- A small spring (stiffness and damping per frame) moves each bar towards its target. The `requestAnimationFrame` loop stops by itself when everything has settled.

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
<title>Bar wave footer</title>
<style>
  :root { --bg: #0e0e0f; --ink: #d8d8dc; --muted: #7c7c84; --accent: #e8452c; }
  html, body { margin: 0; background: var(--bg); color: var(--ink); font: 13px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .spacer { height: 40vh; display: grid; place-items: center; color: var(--muted); }
  footer { padding: 40px 32px 0; border-top: 1px solid #1f1f22; }
  .cols { display: grid; grid-template-columns: 2fr repeat(3, 1fr); gap: 24px; }
  .cols h4 { margin: 0 0 8px; font-size: 11px; font-weight: 500; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; }
  .cols a { display: block; color: var(--ink); text-decoration: none; padding: 2px 0; }
  .cols a:hover, .cols a:focus-visible { color: #fff; }
  .brand b { display: inline-grid; place-items: center; width: 22px; height: 22px; background: var(--accent); color: #fff; border-radius: 4px; margin-right: 8px; }
  .meta { display: flex; justify-content: space-between; color: var(--muted); font-size: 11px; margin: 32px 0 20px; }
  .bars { display: flex; align-items: flex-end; gap: 3px; height: 160px; touch-action: pan-y; }
  .bars span { flex: 1; height: 100%; transform-origin: bottom; transform: scaleY(var(--s, .4)); background: hsl(0 0% var(--l, 40%)); border-radius: 2px 2px 0 0; }
  .bars span.hot { background: var(--accent); }
  @media (max-width: 640px) { .cols { grid-template-columns: 1fr 1fr; } .bars { height: 110px; gap: 2px; } }
</style>
</head>
<body>
<div class="spacer">Scroll down to the footer</div>
<footer>
  <div class="cols">
    <div class="brand"><p><b>A</b>Studio</p><p style="color:var(--muted)">A footer you can play with.</p></div>
    <nav aria-label="Product"><h4>Product</h4><a href="#">Overview</a><a href="#">Pricing</a><a href="#">Changelog</a></nav>
    <nav aria-label="Company"><h4>Company</h4><a href="#">About</a><a href="#">Careers</a><a href="#">Contact</a></nav>
    <nav aria-label="Legal"><h4>Legal</h4><a href="#">Privacy</a><a href="#">Terms</a><a href="#">Security</a></nav>
  </div>
  <div class="meta"><span>© 2026 Studio</span><span>Back to top ↑</span></div>
  <div class="bars" id="bars" aria-hidden="true"></div>
</footer>
<script>
(() => {
  const el = document.getElementById('bars');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RADIUS = 110;          // px, reach of the bulge around the pointer
  const LIFT = 0.55;           // how much the nearest bar grows (fraction of full height)
  const STIFF = 0.16, DAMP = 0.72; // spring feel per frame
  let bars = [], rest = [], cur = [], vel = [], target = [], centers = [];
  let px = null, raf = 0;

  function build() {
    const n = Math.max(24, Math.round(el.clientWidth / 14));
    el.textContent = '';
    bars = []; rest = []; cur = []; vel = []; target = [];
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      // resting skyline: two slow waves plus a little noise
      const t = i / n;
      const h = .35 + .25 * Math.sin(t * Math.PI * 2.2 + .6) * Math.cos(t * 3.1) + .08 * Math.sin(i * 12.9898) ;
      rest[i] = Math.min(.85, Math.max(.12, h));
      cur[i] = target[i] = rest[i]; vel[i] = 0;
      if (i % 9 === 4) s.className = 'hot';
      el.appendChild(s); bars.push(s);
    }
    measure(); paint();
  }
  function measure() { centers = bars.map(b => { const r = b.getBoundingClientRect(); return r.left + r.width / 2; }); }
  function paint() {
    for (let i = 0; i < bars.length; i++) {
      bars[i].style.setProperty('--s', cur[i].toFixed(3));
      const lift = Math.max(0, cur[i] - rest[i]) / LIFT;           // 0..1 how lifted
      bars[i].style.setProperty('--l', (34 + lift * 58).toFixed(1) + '%'); // lifted bars go near white
    }
  }
  function setTargets() {
    for (let i = 0; i < bars.length; i++) {
      let lift = 0;
      if (px !== null) { const d = Math.abs(centers[i] - px); if (d < RADIUS) lift = LIFT * (0.5 + 0.5 * Math.cos(Math.PI * d / RADIUS)); }
      target[i] = Math.min(1, rest[i] + lift);
    }
  }
  function tick() {
    let moving = false;
    for (let i = 0; i < bars.length; i++) {
      vel[i] = (vel[i] + (target[i] - cur[i]) * STIFF) * DAMP;
      cur[i] += vel[i];
      if (Math.abs(vel[i]) > 1e-4 || Math.abs(target[i] - cur[i]) > 1e-3) moving = true;
    }
    paint();
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  function kick() {
    setTargets();
    if (reduce) { for (let i = 0; i < bars.length; i++) cur[i] = target[i]; paint(); return; }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  const footer = el.closest('footer');
  footer.addEventListener('pointermove', e => { px = e.clientX; kick(); });
  footer.addEventListener('pointerleave', () => { px = null; kick(); });
  addEventListener('resize', () => { build(); });
  addEventListener('scroll', measure, { passive: true });
  build();
})();
</script>
</body>
</html>
```

## Parameters to tune

- `RADIUS`: how wide the bulge is in px. 80 to 160 reads as a bump; larger turns into a wave across the whole footer.
- `LIFT`: how far the nearest bar rises, as a fraction of the row height.
- `STIFF` and `DAMP`: spring feel. Lower stiffness feels heavier; damping close to 1 gives more overshoot.
- Bar density (`clientWidth / 14`) and `gap` in CSS: denser bars look more like a chart, wider bars more like an equaliser.
- `i % 9 === 4`: which bars get the accent colour. Set it from data if the bars should mean something.
- `--accent`, `--bg` and the lightness range `34 + lift * 58` for the palette.

## Accessibility and reduced motion

- The bar row is decorative and marked `aria-hidden="true"`; the footer links are ordinary links inside labelled `<nav>` elements with a visible hover and focus colour.
- With `prefers-reduced-motion: reduce` the bars jump straight to their new height with no spring or follow animation.
- `touch-action: pan-y` keeps vertical scrolling working on touch screens.

## Performance notes

- About 60 bars on a 900 px wide footer. Each frame writes two custom properties per bar; transforms and colours do not trigger layout.
- Bar centres are measured once on build and again on scroll and resize, not on every pointer move.
- The animation loop runs only while bars are moving.

## Source

- Shared by Visual Explorer: https://x.com/visualexplr/status/2131491477729534078, design by Samuel (@samgosah).
- Visual Explorer page: https://visualexplorer.app/p/love-me-a-footer-756237
- This guide is an independent reimplementation from the video. It does not use the original code, which was not published.
