---
title: Dimmed cover on pause
slug: dimmed-cover-on-pause
summary: Darken, desaturate and slightly shrink a player's cover art when playback is paused, so the state is visible across the whole player.
pieces: D1230-I2
sources: https://x.com/snitilf/status/2137671190064091420
credit: Idea and the two CSS declarations from a "Design engineering tip" by @snitilf on X. No source code was linked; this guide is an independent reimplementation built around the CSS shown in the video.
requires: CSS filters and the scale property. No libraries.
---

# Dimmed cover on pause

## What it looks like

A music player shows a colourful cover. Pressing pause darkens the cover, drains most of its colour and shrinks it slightly. Pressing play restores it.

## When to use it

Music, podcast and video players where the play icon is small. The same idea suits any state that matters at a glance, such as a muted call tile or an offline device card.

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
<title>Dimmed cover on pause</title>
<style>
  :root { --dim: .45; --sat: .3; --shrink: .94; --time: 240ms; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f5f2; color: #222; font: 15px/1.4 system-ui, sans-serif; }
  .player { width: min(300px, 86vw); padding: 14px; background: #fff; border-radius: 14px; box-shadow: 0 8px 30px rgb(0 0 0 / .08); }
  .cover { aspect-ratio: 4 / 3; border-radius: 8px;
           background: radial-gradient(circle at 65% 45%, #ffd27a 0 8%, #d9682b 22%, transparent 50%), linear-gradient(135deg, #6b3a1e, #1d120c);
           transition: filter var(--time) ease, scale var(--time) ease; }
  [data-paused] .cover { filter: brightness(var(--dim)) saturate(var(--sat)); scale: var(--shrink); }
  .row { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; }
  .row p { margin: 0; }
  .row small { color: #666; }
  button { width: 44px; height: 44px; border: 0; border-radius: 50%; background: #222; color: #fff; font-size: 16px; cursor: pointer; }
  button:focus-visible { outline: 3px solid #245fd6; outline-offset: 3px; }
  @media (prefers-reduced-motion: reduce) {
    .cover { transition: none; }
    [data-paused] .cover { scale: 1; }
  }
</style>
</head>
<body>
<div class="player" id="player">
  <div class="cover" aria-hidden="true"></div>
  <div class="row">
    <div><p>Evening light</p><small id="state" aria-live="polite">Playing</small></div>
    <button id="toggle" type="button" aria-label="Pause">&#10074;&#10074;</button>
  </div>
</div>
<script>
  const player = document.getElementById('player');
  const toggle = document.getElementById('toggle');
  const state = document.getElementById('state');
  toggle.addEventListener('click', () => {
    const paused = player.toggleAttribute('data-paused');
    toggle.textContent = paused ? '\u25B6' : '\u275A\u275A';
    toggle.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    state.textContent = paused ? 'Paused' : 'Playing';
  });
</script>
</body>
</html>
```

## Parameters to tune

- `--dim` (.45): lower values make the paused cover darker.
- `--sat` (.3): 0 is fully grey; 1 keeps full colour.
- `--shrink` (.94): how far the cover recedes.
- `--time` (240ms): length of the transition.

## Accessibility and reduced motion

- Dimming is an extra cue only. The button's accessible name and the status text also report the state.
- The control is a native button with a visible focus ring.
- With `prefers-reduced-motion: reduce`, the transition and the shrink are removed and only the dimming remains.

## Performance notes

The effect uses only `filter` and `scale`, so it does not trigger layout. Avoid animating filters on many large images at once.

## Source

- Original idea: [@snitilf on X](https://x.com/snitilf/status/2137671190064091420)
- This guide is an independent reimplementation; no repository was linked from the post.
