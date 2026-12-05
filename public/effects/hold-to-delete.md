---
title: Hold-to-delete button with a filling progress bar
slug: hold-to-delete
summary: A destructive button that only fires after you hold it for about a second, with a red fill and a countdown that drains if you let go early.
pieces: D1205-W2
sources: https://x.com/insporadesign/status/2128867202522832897
credit: Interaction by Aadi Chowdhury, shared by @insporadesign. This guide is an independent implementation of the behavior shown in the video, not a copy of the original component.
requires: Pointer Events and requestAnimationFrame (all current browsers).
---

# Hold-to-delete button with a filling progress bar

## What it looks like

A dark "Delete project" card has a wide button that reads "Hold to delete project". Pressing and holding it fills the button from left to right with red stripes while its label counts down ("Deleting in 1.1 s"). If you hold until the bar is full, the label switches to "Project deleted". If you release early, the fill drains back and nothing happens.

## When to use it

Irreversible actions where a confirm dialog would add a second click but not real intent: deleting a project, emptying a trash, revoking a key. The hold takes the place of "Are you sure?".

## How it works

- On `pointerdown`, record the start time and run a `requestAnimationFrame` loop. Progress is `elapsed / HOLD_MS`, clamped to 1.
- Write progress into a CSS variable, `--p`. The fill is a pseudo-element scaled with `transform: scaleX(var(--p))`, so only the compositor animates it.
- The label shows the time remaining, rounded to one decimal.
- On `pointerup`, `pointerleave` or `pointercancel` before progress reaches 1, run the loop backwards at a faster rate until progress is 0.
- At progress 1, fire the action once and lock the button.
- Keyboard: holding Space or Enter does the same; releasing the key cancels.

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
<title>Hold to delete</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0b0c; color: #f4f4f5; font: 15px system-ui, sans-serif; }
  .card { width: min(420px, calc(100% - 32px)); padding: 20px; border-radius: 16px; background: #151517; border: 1px solid rgb(255 255 255 / .1); }
  .card h2 { margin: 0 0 6px; font-size: 16px; }
  .card p { margin: 0 0 16px; color: #a1a1aa; line-height: 1.5; }
  .hold {
    --p: 0;
    position: relative; overflow: hidden; width: 100%; height: 44px; border: 0; border-radius: 10px;
    background: #202023; color: inherit; font: inherit; cursor: pointer;
    touch-action: none; user-select: none; -webkit-user-select: none;
  }
  .hold::before {
    content: ""; position: absolute; inset: 0; transform-origin: left center; transform: scaleX(var(--p));
    background: repeating-linear-gradient(90deg, #e5484d 0 6px, #c43338 6px 8px);
  }
  .hold span { position: relative; font-variant-numeric: tabular-nums; }
  .hold:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .hold[data-done="true"] { cursor: default; }
  @media (prefers-reduced-motion: reduce) { .hold::before { background: #e5484d; } }
</style>
</head>
<body>
  <div class="card">
    <h2>Delete project</h2>
    <p>This removes the project, its deployments and its domains. It can’t be undone.</p>
    <button class="hold" id="hold" type="button" aria-live="polite"><span id="label">Hold to delete project</span></button>
  </div>
<script>
(function () {
  var HOLD_MS = 1200;      // how long to hold
  var DRAIN_MS = 350;      // how long the fill takes to drain after an early release
  var btn = document.getElementById('hold');
  var label = document.getElementById('label');
  var p = 0, holding = false, done = false, last = 0, raf = 0;

  function onConfirm() { /* call your delete here */ }

  function render() {
    btn.style.setProperty('--p', p);
    if (done) { label.textContent = 'Project deleted'; return; }
    label.textContent = p > 0 ? 'Deleting in ' + ((1 - p) * HOLD_MS / 1000).toFixed(1) + ' s' : 'Hold to delete project';
  }
  function tick(t) {
    var dt = t - last; last = t;
    p += holding ? dt / HOLD_MS : -dt / DRAIN_MS;
    p = Math.max(0, Math.min(1, p));
    if (p >= 1 && !done) { done = true; holding = false; btn.dataset.done = 'true'; onConfirm(); }
    render();
    raf = (done || (!holding && p === 0)) ? 0 : requestAnimationFrame(tick);
  }
  function start() {
    if (done) return;
    holding = true; last = performance.now();
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function stop() {
    holding = false; last = performance.now();
    if (!done && !raf && p > 0) raf = requestAnimationFrame(tick);
  }

  btn.addEventListener('pointerdown', function (e) { btn.setPointerCapture(e.pointerId); start(); });
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('lostpointercapture', stop);
  btn.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
  btn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') stop(); });
  btn.addEventListener('blur', stop);
  btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();
</script>
</body>
</html>
```

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| `HOLD_MS` | `1200` ms | How long the hold takes. Around one second feels deliberate without being tedious. |
| `DRAIN_MS` | `350` ms | How quickly the fill returns after an early release. |
| Stripe colors | `#e5484d` / `#c43338` | The fill. Swap in your destructive color. |

## Accessibility and reduced motion

- The button works with Space and Enter, so keyboard users get the same hold; releasing the key cancels.
- The label has `aria-live="polite"`, which announces the result. For long holds, consider announcing only the start and end instead of every tenth of a second.
- Offer another route for people who cannot hold a press (a menu item with a confirm dialog, for example).
- Under `prefers-reduced-motion: reduce` the example swaps the stripes for a flat fill. The fill itself stays because it is the control’s feedback.

## Performance notes

The fill is a `scaleX` on a pseudo-element, driven by one CSS variable written once per frame. The loop stops itself when the button is idle or finished.

## Source

- Post: https://x.com/insporadesign/status/2128867202522832897
- Author’s note: Aadi Chowdhury says the component is live on https://chatcn.dev. This guide was written from the video, without access to that component’s source.
