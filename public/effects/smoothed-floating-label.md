---
title: Smoothed floating label
slug: smoothed-floating-label
summary: A floating label that closes a fraction of the remaining distance to the pointer each frame, smoothing out jitter and giving the label weight.
pieces: D1229-I2
sources: https://x.com/karansuthardev/status/2137571776980734211
credit: Idea from a "Design engineering tip" by @karansuthardev on X. No source code was linked; this guide is an independent reimplementation in HTML, CSS and JavaScript written from the post and its video, not the original code.
requires: Pointer Events and requestAnimationFrame. No libraries.
---

# Smoothed floating label

## What it looks like

Moving the pointer over an image reveals a small label. The upper panel attaches the label directly to the pointer. In the lower panel, the label trails slightly behind and settles when the pointer stops.

## When to use it

Custom hover labels on image galleries, portfolios and maps. Avoid lag for tooltips that must stay precisely aligned with small controls or data points.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html` and open it in a current browser.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Smoothed floating label</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: #f5f4ef; color: #222; font: 15px/1.5 system-ui, sans-serif; }
  main { max-width: 640px; margin: auto; display: grid; gap: 16px; }
  h2 { margin: 0 0 6px; font-size: 15px; font-weight: 600; }
  .area { position: relative; height: 220px; overflow: hidden; border-radius: 12px;
          background: linear-gradient(135deg, #c8c58a, #6f9b83 55%, #315f68); }
  .area:focus-visible { outline: 3px solid #245fd6; outline-offset: 3px; }
  .label { position: absolute; top: 0; left: 0; padding: 5px 10px; border-radius: 999px;
           background: #fff; color: #222; white-space: nowrap; pointer-events: none;
           opacity: 0; transition: opacity 120ms; will-change: transform; }
  .label.visible { opacity: 1; }
  @media (prefers-reduced-motion: reduce) { .label { transition: none; } }
</style>
</head>
<body>
<main>
  <section>
    <h2>Direct</h2>
    <div class="area" tabindex="0" data-mode="direct" aria-label="Kingfisher, direct label">
      <span class="label" aria-hidden="true">Kingfisher</span>
    </div>
  </section>
  <section>
    <h2>Smoothed</h2>
    <div class="area" tabindex="0" data-mode="smooth" aria-label="Kingfisher, smoothed label">
      <span class="label" aria-hidden="true">Kingfisher</span>
    </div>
  </section>
</main>
<script>
  const FOLLOW = 0.15;   // fraction of the remaining distance closed per 60 Hz frame
  const OFFSET = 14;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('.area').forEach(area => {
    const label = area.querySelector('.label');
    let x = 0, y = 0, tx = 0, ty = 0, frame = 0, last = 0, visible = false;

    function paint() { label.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'; }

    function aim(px, py) {
      const maxX = Math.max(0, area.clientWidth - label.offsetWidth - 4);
      const maxY = Math.max(0, area.clientHeight - label.offsetHeight - 4);
      tx = Math.max(4, Math.min(maxX, px + OFFSET));
      ty = Math.max(4, Math.min(maxY, py + OFFSET));
    }

    function tick(now) {
      const dt = Math.min(now - last, 64);
      last = now;
      // Frame-rate-independent interpolation.
      const a = 1 - Math.pow(1 - FOLLOW, dt / (1000 / 60));
      x += (tx - x) * a;
      y += (ty - y) * a;
      if (Math.abs(tx - x) < .1 && Math.abs(ty - y) < .1) {
        x = tx; y = ty; frame = 0; paint(); return;
      }
      paint();
      frame = requestAnimationFrame(tick);
    }

    function show(px, py) {
      aim(px, py);
      const direct = area.dataset.mode === 'direct' || reduced.matches;
      if (!visible || direct) {
        cancelAnimationFrame(frame); frame = 0;
        x = tx; y = ty; paint();
      } else if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
      visible = true;
      label.classList.add('visible');
    }

    function hide() {
      visible = false;
      cancelAnimationFrame(frame); frame = 0;
      label.classList.remove('visible');
    }

    area.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = area.getBoundingClientRect();
      show(e.clientX - r.left, e.clientY - r.top);
    });
    area.addEventListener('pointerleave', hide);
    area.addEventListener('focus', () => {
      if (area.matches(':focus-visible')) show(area.clientWidth / 2, area.clientHeight / 2);
    });
    area.addEventListener('blur', hide);
  });
</script>
</body>
</html>
```

## Parameters to tune

- `FOLLOW` (0.15): values around 0.2–0.3 feel more responsive; values below 0.1 feel heavier and laggier. Keep it above 0 and at most 1.
- `OFFSET` (14 px): distance between the pointer and the label.
- The interpolation is adjusted for elapsed time, so the motion looks the same on 60 Hz and 120 Hz displays.

## Accessibility and reduced motion

- The floating label is decorative and hidden from assistive technology; each area has its own accessible name. Keep essential information in the page itself.
- Keyboard focus shows the label in the centre of the area.
- With `prefers-reduced-motion: reduce`, the smoothed label follows the pointer directly and the fade is removed.
- Touch input does not show the hover label. The native cursor remains visible.

## Performance notes

The label moves with `transform`, and its bounds are clamped so it stays inside the area. Each animation loop stops once the label reaches its target or the pointer leaves.

## Source

- Original idea: [@karansuthardev on X](https://x.com/karansuthardev/status/2137571776980734211)
- This guide is an independent reimplementation; no repository was linked from the post.
