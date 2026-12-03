---
title: Swipe-to-dismiss with friction instead of a hard stop
slug: friction-swipe-dismiss
summary: A toast or sheet that can be dragged the wrong way but resists more and more, then stops, instead of refusing to move.
pieces: W9
sources: https://x.com/emilkowalski/status/2109640956882592128
credit: Interaction detail described by @emilkowalski (Sonner). This guide is an independent implementation of the behavior described in the post.
requires: Pointer Events (all current browsers).
---

# Swipe-to-dismiss with friction instead of a hard stop

## What it looks like

A toast sits at the bottom of the screen. Dragging it down dismisses it once you pass a threshold or fling it. Dragging it up does not lock: it follows your finger but slows down and eventually stops, like pulling against a rubber band. On release it springs back.

## When to use it

Toasts, bottom sheets, drawers, any dismissible surface with one allowed direction. The friction makes the "wrong" direction feel physical instead of broken.

## How it works

Let `dy` be the drag distance in px (positive is down, the allowed direction).

- Allowed direction (`dy > 0`): follow the pointer 1:1.
- Disallowed direction (`dy < 0`): apply a damping curve so movement slows to a limit. A common form is `limit * (1 - 1 / (|dy| / limit * k + 1))`, which grows smoothly and saturates near `limit`.
- Release: if `dy` is past a distance threshold, or the release velocity is high, dismiss. Otherwise animate back to 0.

## Prerequisites

None. Vanilla HTML, CSS and JS.

## Implementation

Save as `index.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Swipe with friction</title>
<style>
  body { margin: 0; min-height: 100vh; background: #0a0a0a; color: #fff; font: 15px system-ui, sans-serif; overflow: hidden; }
  .toast {
    position: fixed; left: 50%; bottom: 24px; width: min(360px, calc(100% - 32px));
    translate: -50% 0;
    padding: 14px 16px; border-radius: 14px;
    background: #181818; border: 1px solid rgb(255 255 255 / .12);
    touch-action: none; user-select: none; cursor: grab;
    transform: translateY(var(--dy, 0px));
    transition: transform .28s cubic-bezier(.2,.8,.2,1), opacity .2s;
  }
  .toast[data-dragging="true"] { transition: none; cursor: grabbing; }
  .toast[data-gone="true"] { opacity: 0; transform: translateY(140%); }
  @media (prefers-reduced-motion: reduce) { .toast { transition: opacity .2s; } }
</style>
</head>
<body>
  <div class="toast" id="toast" role="status">Saved. Drag me down to dismiss, or up to feel the friction.</div>
<script>
(function () {
  var el = document.getElementById('toast');
  var LIMIT = 24;          // max px the toast can travel in the disallowed direction
  var K = 1.4;             // friction strength: higher saturates sooner
  var DISMISS_DIST = 60;   // px dragged down to dismiss
  var DISMISS_VELOCITY = 0.5; // px per ms
  var startY = 0, dy = 0, lastY = 0, lastT = 0, v = 0, active = false;

  function damp(d) {                       // d < 0 (disallowed direction)
    var a = Math.abs(d);
    return -LIMIT * (1 - 1 / (a / LIMIT * K + 1));
  }
  function apply(y) { el.style.setProperty('--dy', y + 'px'); }

  el.addEventListener('pointerdown', function (e) {
    active = true; startY = lastY = e.clientY; lastT = e.timeStamp; v = 0; dy = 0;
    el.dataset.dragging = 'true';
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', function (e) {
    if (!active) return;
    var raw = e.clientY - startY;
    dy = raw >= 0 ? raw : damp(raw);
    var dt = e.timeStamp - lastT;
    if (dt > 0) v = (e.clientY - lastY) / dt;
    lastY = e.clientY; lastT = e.timeStamp;
    apply(dy);
  });
  function end() {
    if (!active) return;
    active = false; el.dataset.dragging = 'false';
    if (dy > DISMISS_DIST || v > DISMISS_VELOCITY) {
      el.dataset.gone = 'true';
      el.addEventListener('transitionend', function () { el.remove(); }, { once: true });
    } else {
      apply(0);                            // spring back
    }
  }
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
})();
</script>
</body>
</html>
```

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| `LIMIT` | `24` px | How far the toast can be pulled the wrong way. Smaller feels stiffer. |
| `K` | `1.4` | How quickly resistance builds. |
| `DISMISS_DIST` | `60` px | Distance that commits the dismissal. |
| `DISMISS_VELOCITY` | `0.5` px/ms | A fast flick dismisses even short drags. |

## Accessibility and reduced motion

- Provide a non-gesture way to dismiss (a close button or Escape) and keep `role="status"` (or `alert`) so it is announced.
- Do not make the gesture the only path. Pause auto-dismiss timers while the toast is focused or dragged.
- Under `prefers-reduced-motion: reduce` the example only fades.

## Performance notes

Only `transform` changes during the drag, via a CSS variable, so it stays on the compositor. `touch-action: none` on the toast stops the page from scrolling while dragging; scope it to the toast, not the page.

## Source

- Post: https://x.com/emilkowalski/status/2109640956882592128
- Related: Sonner (the toast library the detail comes from).
