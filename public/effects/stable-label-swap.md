---
title: A button label that changes without moving its neighbours
slug: stable-label-swap
summary: A button whose label changes (Add to cart, Added) keeps one width because every possible label is stacked in the same CSS grid cell, so the buttons beside it never shift.
pieces: D1218-I2
sources: https://x.com/aleksksaa/status/2133609902031720747
credit: Idea from a "design engineering tip" by @aleksksaa (Sasha) on X. No source code was linked; this guide is an independent reimplementation in HTML and CSS written from the post and its video, not the original code.
requires: CSS grid with several items in one cell (all current browsers). No libraries.
---

# A button label that changes without moving its neighbours

## What it looks like

A row of buttons: Ask AI, a pink action button, Save, Cancel. On the left, pressing the pink button swaps "Add to cart" for the shorter "Added", the button shrinks, and Save and Cancel slide left; the next press shows "Add to cart again", the button grows, and the neighbours slide right. On the right, the same presses change the label with a short crossfade while the button and its neighbours stay exactly where they are.

## When to use it

Any control whose text changes with state: add to cart and added, copy and copied, save and saving, follow and following, submit and sending. Layout shifts under the pointer make a control feel loose and can make the next click land on the wrong button.

## How it works

- The stable button contains a `.label-stack` with `display: inline-grid`.
- Every label is placed in the same cell with `grid-area: 1 / 1`. Grid sizes that cell to the largest item, so the stack, and therefore the button, is as wide as the longest label whatever is showing.
- Only one label is visible at a time. The others stay in the layout with `opacity: 0`, which also makes a crossfade possible by transitioning `opacity`.
- The stacked labels are `aria-hidden`, and a visually hidden span holds the current label so assistive technology reads only the current state.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html` and open it in a current browser. Press each pink button a few times and watch the buttons beside it:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>A button that changes its label without moving its neighbours</title>
<style>
  :root { --bg: #f6f6f4; --card: #fff; --line: #e7e7e4; --text: #1c1c1e; --muted: #8b8b90; --accent: #e5197f; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--text);
         font: 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .page { max-width: 980px; margin: 0 auto; padding: 28px 20px 40px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .sub { color: var(--muted); margin: 0 0 22px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  @media (max-width: 760px) { .cols { grid-template-columns: 1fr; } }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 22px; }
  .card h2 { font-size: 14px; margin: 0 0 16px; color: var(--muted); font-weight: 600; }
  .bar { display: flex; align-items: center; gap: 8px; }
  .ghost { border: 1px solid var(--line); background: #fff; border-radius: 999px; padding: 8px 14px; font: inherit; cursor: pointer; }
  .primary { border: 0; background: var(--accent); color: #fff; border-radius: 999px; padding: 8px 16px; font: inherit; font-weight: 600; cursor: pointer; }
  .primary:focus-visible, .ghost:focus-visible { outline: 2px solid #1c1c1e; outline-offset: 2px; }
  .caption { margin: 14px 4px 0; font-size: 13px; color: var(--muted); }

  /* Naive: the label is plain text, so the button is as wide as the current label. */
  .naive .primary { white-space: nowrap; }

  /* Stable: every label sits in the same grid cell. The cell is as wide as the widest label,
     so the button keeps one width whichever label is showing. */
  .stable .label-stack { display: inline-grid; justify-items: center; }
  .stable .label-stack > span { grid-area: 1 / 1; white-space: nowrap; transition: opacity 160ms ease; }
  .stable .label-stack > span[data-on="false"] { opacity: 0; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  @media (prefers-reduced-motion: reduce) {
    .stable .label-stack > span { transition: none; }
  }
</style>
</head>
<body>
<div class="page">
  <h1>A button that changes its label without moving its neighbours</h1>
  <p class="sub">Press each pink button a few times. On the left the neighbours shift; on the right nothing moves.</p>
  <div class="cols">
    <section class="card naive">
      <h2>Label as plain text</h2>
      <div class="bar">
        <button class="ghost" type="button">Ask AI</button>
        <button class="primary" type="button" id="naiveBtn">Add to cart</button>
        <button class="ghost" type="button">Save</button>
        <button class="ghost" type="button">Cancel</button>
      </div>
      <p class="caption">The button grows and shrinks with its label, and pushes the buttons next to it.</p>
    </section>
    <section class="card stable">
      <h2>All labels stacked in one grid cell</h2>
      <div class="bar">
        <button class="ghost" type="button">Ask AI</button>
        <button class="primary" type="button" id="stableBtn">
          <span class="label-stack" aria-hidden="true">
            <span data-on="true">Add to cart</span>
            <span data-on="false">Added</span>
            <span data-on="false">Add to cart again</span>
          </span>
          <span class="sr" id="stableLive">Add to cart</span>
        </button>
        <button class="ghost" type="button">Save</button>
        <button class="ghost" type="button">Cancel</button>
      </div>
      <p class="caption">The button is always as wide as its longest label, so the row never jumps. Labels crossfade.</p>
    </section>
  </div>
</div>
<script>
  const labels = ['Add to cart', 'Added', 'Add to cart again'];

  const naive = document.getElementById('naiveBtn');
  let n = 0;
  naive.addEventListener('click', () => { n = (n + 1) % labels.length; naive.textContent = labels[n]; });

  const stable = document.getElementById('stableBtn');
  const spans = [...stable.querySelectorAll('.label-stack > span')];
  const live = document.getElementById('stableLive');
  let s = 0;
  stable.addEventListener('click', () => {
    s = (s + 1) % labels.length;
    spans.forEach((el, i) => el.setAttribute('data-on', i === s ? 'true' : 'false'));
    live.textContent = labels[s];
  });
</script>
</body>
</html>
```

For a button that also shows an icon or spinner, put the icon outside the stack so it keeps its place while the labels swap.

## Parameters to tune

- Crossfade duration (160 ms): shorter feels instant, longer feels soft. Keep it under about 250 ms for a button state.
- Horizontal padding on the button stays the same; the width difference comes only from the labels.
- If labels can be translated, the cell grows to the longest translation automatically, which is the main advantage over a fixed pixel width.

## Accessibility and reduced motion

- Hide the stacked labels from assistive technology with `aria-hidden="true"` and expose the current label once, as the visually hidden span does, or set an `aria-label` that you update with the state.
- Use a real `<button>` so keyboard activation and focus work without extra code, and keep a visible `:focus-visible` outline.
- Under `prefers-reduced-motion: reduce`, the opacity transition is removed and labels swap instantly; the width still never changes.

## Performance notes

Opacity transitions run on the compositor. The grid layout is computed once per label set, and swapping labels does not change the button's size, so nothing around it is laid out again.

## Source

- Original idea: [@aleksksaa on X](https://x.com/aleksksaa/status/2133609902031720747)
- This guide is an independent reimplementation; no repository was linked from the post.
