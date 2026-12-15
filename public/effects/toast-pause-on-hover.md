---
title: A toast that waits while you read it
slug: toast-pause-on-hover
summary: A toast whose auto-dismiss timer is a CSS animation, paused while the pointer rests on it or while keyboard focus is inside it.
pieces: D1216-I1
sources: https://x.com/andreaskruszaki/status/2132781462546268513
credit: Idea by @andreaskruszaki (Andreas). No source code was published with the post; the code here is an independent reimplementation of the idea.
requires: Any modern browser with CSS animations and the Web Animations API (animationend event).
---

# A toast that waits while you read it

## What it looks like

A confirmation toast ("Link copied") slides in and starts a countdown, shown here as a thin progress bar along its bottom edge. When the pointer rests on the toast, the countdown stops and the toast stays put. When the pointer leaves, the countdown picks up where it stopped and the toast leaves when it runs out.

## When to use it

Any toast or snackbar that disappears on a timer, especially one with an action (Undo, View, Retry) that people need time to read and reach. It keeps the toast from leaving while someone is reading it or moving toward its button.

## Prerequisites

None. Plain HTML, CSS and a little JavaScript.

## Implementation

The idea from the post: run the toast's timer as a CSS animation and pause that animation on hover with `:hover { animation-play-state: paused }`. The toast is dismissed when the animation ends (`animationend`), so pausing the animation pauses the dismissal, with no separate `setTimeout` to keep in sync. `:focus-within` extends the same pause to keyboard focus.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Toast that pauses on hover</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font: 15px/1.4 system-ui, sans-serif; background: #f3f3f1; color: #1d1d1f; }
  .card { background: #e9e9e6; border-radius: 18px; padding: 28px 32px; width: 320px; }
  .card h1 { font-size: 18px; margin: 0 0 4px; }
  .card p { margin: 0 0 18px; color: #555; }
  button { font: inherit; border: 0; border-radius: 10px; padding: 10px 16px; cursor: pointer; }
  #copy { background: #111; color: #fff; }

  .toast { position: fixed; left: 50%; bottom: 32px; transform: translate(-50%, 16px);
           display: flex; align-items: center; gap: 16px; min-width: 280px;
           background: #111; color: #fff; border-radius: 12px; padding: 14px 16px 16px;
           opacity: 0; pointer-events: none; overflow: hidden;
           transition: opacity .2s ease, transform .2s ease; }
  .toast.is-visible { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
  .toast button { background: transparent; color: #fff; padding: 4px 8px; text-decoration: underline; }

  /* The timer: a bar that shrinks from full width to nothing. */
  .toast .timer { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%;
                  background: #7fb3ff; transform-origin: left center;
                  animation: toast-countdown var(--toast-duration, 4000ms) linear forwards; }
  @keyframes toast-countdown { from { transform: scaleX(1); } to { transform: scaleX(0); } }

  /* Pause the timer while the pointer is over the toast or focus is inside it. */
  .toast:hover .timer,
  .toast:focus-within .timer { animation-play-state: paused; }

  @media (prefers-reduced-motion: reduce) {
    .toast { transition: none; }
  }
</style>
</head>
<body>
  <div class="card">
    <h1>Q3 report</h1>
    <p>Shared with 4 people</p>
    <button id="copy" type="button">Copy link</button>
  </div>

  <div class="toast" id="toast" role="status" aria-live="polite">
    <span>Link copied</span>
    <button type="button" id="undo">Undo</button>
    <span class="timer" aria-hidden="true"></span>
  </div>

<script>
  var toast = document.getElementById('toast');
  var timer = toast.querySelector('.timer');
  var DURATION = 4000; // ms the toast stays up when nothing pauses it

  function showToast() {
    toast.style.setProperty('--toast-duration', DURATION + 'ms');
    toast.classList.add('is-visible');
    // Restart the countdown animation from the beginning.
    timer.style.animation = 'none';
    void timer.offsetWidth;
    timer.style.animation = '';
  }

  function hideToast() {
    toast.classList.remove('is-visible');
  }

  // The animation is the timer: when it finishes, the toast leaves.
  timer.addEventListener('animationend', hideToast);

  document.getElementById('copy').addEventListener('click', showToast);
  document.getElementById('undo').addEventListener('click', hideToast);
</script>
</body>
</html>
```

## Parameters to tune

- `--toast-duration` / `DURATION`: how long the toast stays up when nothing pauses it. 4 s is a reasonable default; longer for toasts with an action.
- Pause triggers: `:hover` and `:focus-within` are used here. A reply on the post suggests also pausing while the browser tab is hidden; you can do that by setting `animation-play-state: paused` on the timer when `document.hidden` is true.
- Entrance and exit: the opacity and transform transition only affects how the toast appears and leaves, not the countdown.

## Accessibility and reduced motion

- The toast uses `role="status"` with `aria-live="polite"`, so screen readers announce it without interrupting.
- `:focus-within` pauses the timer while keyboard focus is inside the toast, so tabbing to its action keeps it on screen.
- Toasts that carry important information or an action should also offer a manual dismiss, and WCAG 2.2.1 asks that time limits can be turned off, adjusted or extended; pausing on hover and focus helps, but do not rely on a short timer alone for critical messages.
- With `prefers-reduced-motion: reduce`, the slide and fade are removed. The countdown bar still runs because it is the timer, not decoration; if you prefer, hide the bar and keep the same timing.

## Performance notes

The countdown animates `transform: scaleX()`, which the compositor can handle without layout or paint. Pausing is handled entirely by CSS, so there are no timers to clear and nothing runs while the toast is hidden.

## Source

- Original idea: [@andreaskruszaki on X](https://x.com/andreaskruszaki/status/2132781462546268513)
- This guide is an independent reimplementation; no repository was linked from the post.
