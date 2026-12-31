---
title: Range selection with an anchor
slug: range-selection-anchor
summary: A multi-select list where the first selected row stays as an anchor; Shift plus the arrow keys extends or shrinks the range from it, so an overshoot is corrected by stepping back instead of starting over.
pieces: D0101-I1
sources: https://x.com/agrrixm/status/2138590993410629803
credit: Idea from @agrrixm on X. No source code was linked; this guide is an independent reimplementation in HTML, CSS and JavaScript written from the post and its video, not the original code.
requires: Nothing beyond a current browser. No libraries.
---

# Range selection with an anchor

## What it looks like

An issue list in a dark panel. Clicking a row selects it and makes it the anchor. Holding Shift and pressing the down arrow extends the selection row by row; the counter reads 1, 3, 4, 5 selected. Pressing Shift and the up arrow walks the moving end back toward the anchor, so the selection shrinks again instead of jumping or resetting. A plain arrow key (or plain click) moves the anchor.

## When to use it

Any list or table with multi-select: inboxes, issue trackers, file lists, layer panels. It matches how desktop file managers and text selection behave, so keyboard users get the range they expect and can fix an overshoot.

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
<title>Range selection with an anchor</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px;
         background: #0f0f13; color: #e9e9ee; font: 14px/1.4 system-ui, sans-serif; }
  .panel { width: min(440px, 100%); background: #1a1a21; border: 1px solid #2a2a33; border-radius: 12px; padding: 12px; }
  .head { display: flex; justify-content: space-between; align-items: center; padding: 4px 6px 10px; }
  .count { font-size: 12px; color: #9a9aa6; }
  ul { list-style: none; margin: 0; padding: 0; outline: none; }
  li { display: flex; gap: 10px; align-items: center; padding: 8px 10px; margin: 2px 0; border-radius: 8px;
       border: 1px solid transparent; cursor: default; user-select: none;
       transition: background-color 120ms ease, border-color 120ms ease; }
  li .box { width: 14px; height: 14px; border-radius: 4px; border: 1px solid #555; flex: none; display: grid; place-items: center; font-size: 10px; }
  li .id { color: #8a8a96; font-variant-numeric: tabular-nums; width: 56px; }
  li[aria-selected="true"] { background: #2b2948; }
  li[aria-selected="true"] .box { background: #6d66d9; border-color: #6d66d9; }
  li[aria-selected="true"] .box::after { content: "\2713"; color: #fff; }
  ul:focus-visible li.focus, li.focus { border-color: #6d66d9; }
  li.anchor .id::after { content: " \2022"; color: #6d66d9; }
  .hint { margin-top: 10px; font-size: 12px; color: #8a8a96; }
  kbd { font: inherit; padding: 1px 5px; border: 1px solid #3a3a44; border-radius: 4px; }
  @media (prefers-reduced-motion: reduce) { li { transition: none; } }
</style>
</head>
<body>
<div class="panel">
  <div class="head"><strong id="label">Issues</strong><span class="count" id="count" aria-live="polite">0 selected</span></div>
  <ul id="list" role="listbox" aria-labelledby="label" aria-multiselectable="true" tabindex="0">
    <li role="option" id="o0"><span class="box"></span><span class="id">UX-124</span>Fix login redirect</li>
    <li role="option" id="o1"><span class="box"></span><span class="id">UX-125</span>Update empty states</li>
    <li role="option" id="o2"><span class="box"></span><span class="id">UX-126</span>Add keyboard shortcuts</li>
    <li role="option" id="o3"><span class="box"></span><span class="id">UX-127</span>Polish mobile layout</li>
    <li role="option" id="o4"><span class="box"></span><span class="id">UX-128</span>Review release notes</li>
  </ul>
  <p class="hint">Click a row, then hold <kbd>Shift</kbd> and press <kbd>&darr;</kbd> / <kbd>&uarr;</kbd>. Shift-click also extends from the anchor.</p>
</div>
<script>
  const list = document.getElementById('list');
  const items = [...list.querySelectorAll('[role="option"]')];
  const count = document.getElementById('count');
  let anchor = 0, focus = 0;

  function render() {
    const lo = Math.min(anchor, focus), hi = Math.max(anchor, focus);
    items.forEach((el, i) => {
      el.setAttribute('aria-selected', String(i >= lo && i <= hi));
      el.classList.toggle('focus', i === focus);
      el.classList.toggle('anchor', i === anchor && lo !== hi);
    });
    list.setAttribute('aria-activedescendant', items[focus].id);
    items[focus].scrollIntoView({ block: 'nearest' });
    count.textContent = (hi - lo + 1) + ' selected';
  }

  // The anchor only moves on a plain click or a plain arrow key.
  // Shift moves the other end, so going back past an overshoot shrinks the range.
  function moveTo(i, extend) {
    focus = Math.max(0, Math.min(items.length - 1, i));
    if (!extend) anchor = focus;
    render();
  }

  list.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveTo(focus + 1, e.shiftKey); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveTo(focus - 1, e.shiftKey); }
    else if (e.key === 'Home') { e.preventDefault(); moveTo(0, e.shiftKey); }
    else if (e.key === 'End') { e.preventDefault(); moveTo(items.length - 1, e.shiftKey); }
    else if (e.key === 'Escape') { e.preventDefault(); anchor = focus; render(); }
  });
  items.forEach((el, i) => el.addEventListener('mousedown', (e) => {
    e.preventDefault(); list.focus(); moveTo(i, e.shiftKey);
  }));
  render();
</script>
</body>
</html>
```

The whole behaviour is two numbers: `anchor` and `focus`. The selection is every row between them. Shift changes only `focus`; anything without Shift sets both.

## Parameters to tune

- Keys: Home and End jump to the ends (and extend with Shift). Add Page Up and Page Down the same way.
- Shift-click uses the same rule, so mouse and keyboard agree.
- Escape collapses the range to the focused row; change this if Escape should clear the selection entirely.
- For Cmd or Ctrl toggling of single rows, keep a separate set of toggled ids and apply the anchor range on top of it.

## Accessibility and reduced motion

- The list is a `listbox` with `aria-multiselectable="true"`; each row is an `option` with `aria-selected`, and `aria-activedescendant` follows the focused row, so screen readers announce the moving end.
- The count is in an `aria-live="polite"` region.
- The only motion is a short colour transition, removed under `prefers-reduced-motion: reduce`.

## Performance notes

Rendering touches every row on each key press. That is fine for hundreds of rows; for very long virtualised lists, store the range and compute `aria-selected` only for rendered rows.

## Source

- Post and video: https://x.com/agrrixm/status/2138590993410629803
- This guide is an independent reimplementation, tested in a headless Chrome: click, Shift+Down four times (5 selected), Shift+Up twice (3 selected), plain Down (1 selected).
