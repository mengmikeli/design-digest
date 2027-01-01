---
title: Press only the background of a button
slug: button-background-press
summary: Pressing a button shrinks only its background layer, giving a tactile response while the label stays the same size and remains sharp.
pieces: D0102-I2
sources: https://x.com/karansuthardev/status/2138994903904403743
credit: Idea from a design engineering tip by @karansuthardev (Karan Suthar) on X. No source code was linked; this guide is an independent reimplementation in HTML and CSS, not the original code.
requires: CSS pseudo-elements and transitions. No libraries.
---

# Press only the background of a button

## What it looks like

Two Save changes buttons sit side by side. Pressing the first shrinks the whole button, including its text. Pressing the second shrinks only the dark pill behind the text, and the label stays still.

## When to use it

Prominent buttons, especially those with small or detailed labels, where a press should feel physical without making the text move.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html` and open it in a current browser. Hold each button with the pointer, or focus a button and hold Space.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Press only the background of a button</title>
<style>
  :root { --press-scale: .94; --press-time: 140ms; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         background: #f8f5ed; color: #292722; font: 16px/1.4 system-ui, sans-serif; }
  main { display: flex; flex-wrap: wrap; justify-content: center; gap: 20px; padding: 24px; }
  section { width: 280px; padding: 20px; background: #eeeadf; border-radius: 12px;
            display: grid; justify-items: center; gap: 40px; }
  h2 { margin: 0; font-size: 14px; }
  button { min-width: 160px; padding: 16px 28px; border: 0; border-radius: 999px;
           font: inherit; color: #fff; background: #22211d; cursor: pointer;
           touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  button:focus-visible { outline: 3px solid #245fc7; outline-offset: 5px; }

  .whole { transition: transform var(--press-time) ease-out; }
  .whole:active { transform: scale(var(--press-scale)); }

  .background-only { position: relative; isolation: isolate; background: transparent; }
  .background-only::before {
    content: ""; position: absolute; inset: 0; z-index: -1;
    border-radius: inherit; background: #22211d;
    transition: transform var(--press-time) ease-out;
  }
  .background-only:active::before { transform: scale(var(--press-scale)); }

  @media (prefers-reduced-motion: reduce) {
    .whole, .background-only::before { transition: none; }
    .whole:active { transform: none; }
    .background-only:active::before { transform: none; background: #48463e; }
    .whole:active { background: #48463e; }
  }
  @media (forced-colors: active) {
    button { border: 1px solid ButtonText; }
    .background-only::before { background: ButtonFace; }
    .background-only { background: ButtonFace; color: ButtonText; }
  }
</style>
</head>
<body>
<main>
  <section>
    <h2>Whole button scales</h2>
    <button class="whole" type="button">Save changes</button>
  </section>
  <section>
    <h2>Background only scales</h2>
    <button class="background-only" type="button">Save changes</button>
  </section>
</main>
</body>
</html>
```

## Parameters to tune

- `--press-scale`: `.94` here makes the comparison easy to see; try `.96` to `.98` for a subtler press.
- `--press-time`: `140ms`. A short transition keeps the response feeling immediate.
- The background colour and any shadow belong on `::before`; use `border-radius: inherit` to keep its shape aligned with the button.

## Accessibility and reduced motion

- Both controls are native buttons and support pointer and keyboard activation.
- The button's own box does not shrink, so its hit area and focus outline stay unchanged.
- With reduced motion, neither button scales; a lighter background indicates the press instead.

## Performance notes

The effect animates only the pseudo-element's `transform`. `isolation: isolate` keeps the negative stacking layer inside the button and above its surroundings. No JavaScript is needed.

## Source

- Original idea: [@karansuthardev on X](https://x.com/karansuthardev/status/2138994903904403743)
- This guide is an independent reimplementation; no repository was linked from the post.
