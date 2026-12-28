---
title: Interruptible spring toggle
slug: interruptible-spring-toggle
summary: A toggle driven by a spring that preserves its current velocity when reversed mid-motion, compared with an eased transition that restarts from rest.
pieces: D1229-I1
sources: https://x.com/Nil_phy_dreamer/status/2137577231212040651
credit: Idea from a "Design engineering tip" by @Nil_phy_dreamer on X. No source code was linked; this guide is an independent reimplementation in HTML, CSS and JavaScript written from the post and its video, not the original code.
requires: requestAnimationFrame and the Web Animations API. No libraries.
---

# Interruptible spring toggle

## What it looks like

Two switches sit side by side. Click either one, then click it again before it lands. The eased switch starts a new transition from zero speed. The spring switch carries its momentum for a moment and turns around smoothly.

## When to use it

Toggles, draggable controls, sheets and any interface element that people can reverse or cancel while it is moving.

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
<title>Interruptible spring toggle</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         background: #f6f5f2; color: #222; font: 15px/1.5 system-ui, sans-serif; }
  main { display: grid; gap: 24px; justify-items: center; padding: 24px; }
  .pair { display: flex; gap: 48px; flex-wrap: wrap; justify-content: center; }
  .item { display: grid; gap: 12px; justify-items: center; }
  .switch { position: relative; width: 120px; height: 64px; border: 0; border-radius: 32px;
            background: #d6d5d0; padding: 0; cursor: pointer; }
  .switch[aria-checked="true"] { background: #8b6ce0; }
  .knob { position: absolute; top: 6px; left: 6px; width: 52px; height: 52px;
          border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgb(0 0 0 / .2); }
  button:focus-visible { outline: 3px solid #245fd6; outline-offset: 4px; }
  #both { font: inherit; padding: 8px 16px; border-radius: 999px; border: 1px solid #bbb;
          background: white; cursor: pointer; }
  p { margin: 0; max-width: 36ch; text-align: center; }
</style>
</head>
<body>
<main>
  <p>Click a switch, then click it again before it lands.</p>
  <div class="pair">
    <div class="item">
      <button class="switch" id="eased" role="switch" aria-checked="false" aria-label="Eased toggle"><span class="knob"></span></button>
      <span>Eased</span>
    </div>
    <div class="item">
      <button class="switch" id="spring" role="switch" aria-checked="false" aria-label="Spring toggle"><span class="knob"></span></button>
      <span>Spring</span>
    </div>
  </div>
  <button id="both" type="button">Toggle both</button>
</main>
<script>
  const TRAVEL = 56;
  const STIFFNESS = 180;
  const DAMPING = 20;
  const MASS = 1;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function flip(button) {
    const on = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(on));
    return on ? TRAVEL : 0;
  }

  // Eased comparison: each change starts a fresh ease-in-out animation.
  const eased = document.getElementById('eased');
  const easedKnob = eased.querySelector('.knob');
  let easedAnim = null;
  eased.addEventListener('click', () => {
    const target = flip(eased);
    const transform = getComputedStyle(easedKnob).transform;
    const from = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41;
    if (easedAnim) easedAnim.cancel();
    easedKnob.style.transform = 'translateX(' + target + 'px)';
    if (!reduced.matches) {
      easedAnim = easedKnob.animate(
        [{transform: 'translateX(' + from + 'px)'}, {transform: 'translateX(' + target + 'px)'}],
        {duration: 450, easing: 'cubic-bezier(.65, 0, .35, 1)'}
      );
    }
  });

  // Spring: changing the target keeps position and velocity.
  const spring = document.getElementById('spring');
  const springKnob = spring.querySelector('.knob');
  let position = 0, velocity = 0, target = 0, frame = 0, last = 0;

  function paint() { springKnob.style.transform = 'translateX(' + position + 'px)'; }

  function tick(now) {
    let dt = Math.min((now - last) / 1000, .064);
    last = now;
    // Fixed small steps keep the integration stable.
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240);
      const force = -STIFFNESS * (position - target) - DAMPING * velocity;
      velocity += force / MASS * h;
      position += velocity * h;
      dt -= h;
    }
    if (Math.abs(position - target) < .05 && Math.abs(velocity) < .5) {
      position = target; velocity = 0; frame = 0; paint(); return;
    }
    paint();
    frame = requestAnimationFrame(tick);
  }

  spring.addEventListener('click', () => {
    target = flip(spring);
    if (reduced.matches) {
      cancelAnimationFrame(frame); frame = 0;
      position = target; velocity = 0; paint(); return;
    }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  });

  document.getElementById('both').addEventListener('click', () => {
    eased.click(); spring.click();
  });
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    cancelAnimationFrame(frame); frame = 0;
    position = target; velocity = 0; paint();
    if (easedAnim) easedAnim.cancel();
  });
</script>
</body>
</html>
```

## Parameters to tune

- `STIFFNESS` (180): higher values make the switch move faster.
- `DAMPING` (20): lower values add bounce. Critical damping is `2 * Math.sqrt(STIFFNESS * MASS)`, about 26.8 here; use that value when the control should not overshoot.
- `MASS` (1): higher values make the knob feel heavier.
- `TRAVEL` (56 px): track width minus knob width minus twice the inset.

## Accessibility and reduced motion

- Both controls are native buttons with `role="switch"` and `aria-checked`, so Enter and Space operate them and screen readers announce their state.
- The accessible state changes immediately on activation, without waiting for the animation.
- With `prefers-reduced-motion: reduce`, both knobs move directly to their final position.

## Performance notes

Only `transform` changes during movement. The spring loop stops when the knob settles, and no animation runs while the page is idle.

## Source

- Original idea: [@Nil_phy_dreamer on X](https://x.com/Nil_phy_dreamer/status/2137577231212040651)
- This guide is an independent reimplementation; no repository was linked from the post.
