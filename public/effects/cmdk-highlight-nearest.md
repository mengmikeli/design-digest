---
title: The highlight moves, not the list
slug: cmdk-highlight-nearest
summary: A command menu where keyboard navigation moves the highlighted row and scrolls the list only when that row reaches an edge, using scrollIntoView({ block: 'nearest' }) instead of the default, which pins the row to the top on every arrow press.
pieces: D1218-I1
sources: https://x.com/gabriell_lab/status/2133562172168962364
credit: Idea from a "Design engineering tip" by @gabriell_lab (Gabriel) on X. No source code was linked; this guide is an independent reimplementation in HTML, CSS and JavaScript written from the post and its side-by-side video, not the original code.
requires: Element.scrollIntoView() with the block option (all current browsers). No libraries.
---

# The highlight moves, not the list

## What it looks like

Two identical command menus sit side by side. In the left one, every press of the down arrow scrolls the list so the highlighted row jumps to the top, and the rows slide under a highlight that seems stuck in place. In the right one, the highlight walks down the visible rows and the list stays still; only when the highlight reaches the bottom edge does the list scroll, and only by one row. Arrow up behaves the same way in reverse.

## When to use it

Command palettes, comboboxes, mention pickers, searchable selects and any list where people move a selection with the keyboard. The eye follows the highlight, so the highlight should be the thing that moves. A list that jumps on every key press makes the selection hard to track and feels jumpy, especially when holding an arrow key.

## How it works

- `scrollIntoView()` with no options uses `block: 'start'`, which aligns the element with the top of the scroll container. Called after every arrow press, it pins the highlighted row to the top and the list slides beneath it.
- `scrollIntoView({ block: 'nearest' })` does nothing while the element is already fully visible. When the element is outside the visible area, it scrolls the smallest distance that brings it into view, so the list moves only at the edges.
- `scroll-padding-block` on the list keeps a little breathing room between the highlighted row and the edge when the list does scroll.
- The selection itself is state: one index per list, painted with `aria-selected`, and moved with wrap-around.
- Pointer hover only moves the highlight after the mouse itself has moved (`mousemove` sets a flag that arrow keys clear). Otherwise, when the list scrolls under a resting cursor, hover would steal the highlight from the keyboard.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html` and open it in a current browser. Press the down and up arrow keys, or use the buttons, and compare the two menus:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The highlight moves, not the list</title>
<style>
  :root { color-scheme: light; --bg: #f4f4f5; --card: #ffffff; --line: #e6e6e9; --text: #1d1d20; --muted: #8a8a93; --hi: #efeff1; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--text);
         font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .page { max-width: 1040px; margin: 0 auto; padding: 28px 20px 40px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .sub { color: var(--muted); margin: 0 0 20px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  @media (max-width: 760px) { .cols { grid-template-columns: 1fr; } }
  .panel { background: var(--card); border: 1px solid var(--line); border-radius: 16px; overflow: hidden;
           box-shadow: 0 8px 30px rgb(0 0 0 / 0.05); }
  .search { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--line); color: var(--muted); }
  .search input { flex: 1; border: 0; outline: 0; font: inherit; background: transparent; color: var(--text); }
  .list { height: 264px; overflow-y: auto; padding: 6px; scroll-padding-block: 6px; }
  .group { padding: 8px 10px 4px; font-size: 12px; color: var(--muted); }
  .row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; cursor: default; }
  .row[aria-selected="true"] { background: var(--hi); }
  .row .ico { width: 16px; height: 16px; border-radius: 4px; border: 1.5px solid #b9b9c0; flex: none; }
  .row .keys { margin-left: auto; display: flex; gap: 4px; }
  kbd { font: 11px/1 ui-monospace, Menlo, monospace; color: var(--muted); background: #f6f6f7; border: 1px solid var(--line);
        border-radius: 5px; padding: 3px 5px; }
  .foot { display: flex; gap: 14px; padding: 8px 14px; border-top: 1px solid var(--line); color: var(--muted); font-size: 12px; }
  .caption { display: flex; align-items: center; gap: 8px; margin: 12px 4px 6px; font-weight: 600; }
  .dot { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid #b9b9c0; display: inline-grid; place-items: center; }
  .good .dot { border-color: #2f80ed; background: #2f80ed; }
  .good .dot::after { content: ""; width: 5px; height: 3px; border-left: 1.5px solid #fff; border-bottom: 1.5px solid #fff; transform: rotate(-45deg) translateY(-1px); }
  code { font: 12px/1.4 ui-monospace, Menlo, monospace; background: #f1f1f3; border-radius: 6px; padding: 4px 8px; display: inline-block; margin-left: 4px; }
  .controls { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 20px; align-items: center; }
  button { font: inherit; border: 1px solid var(--line); background: #fff; border-radius: 999px; padding: 7px 14px; cursor: pointer; }
  button:focus-visible, input:focus-visible { outline: 2px solid #2f80ed; outline-offset: 2px; }
  .hint { color: var(--muted); font-size: 13px; }
</style>
</head>
<body>
<div class="page">
  <h1>In a command menu, the highlight should move, not the list</h1>
  <p class="sub">Use the arrow keys (or the buttons) in either menu and compare how the list scrolls.</p>
  <div class="cols">
    <section>
      <div class="panel" data-mode="start">
        <div class="search"><span aria-hidden="true">&#9906;</span><input type="text" placeholder="Type a command or search..." aria-label="Search commands, default scrolling" autocomplete="off"></div>
        <div class="list" role="listbox" aria-label="Commands, default scrolling"></div>
        <div class="foot"><span>&uarr; &darr; Navigate</span><span>&#8629; Open</span><span>esc Close</span></div>
      </div>
      <div class="caption"><span class="dot"></span>Every key press moves the list</div>
      <code>row.scrollIntoView()</code>
    </section>
    <section>
      <div class="panel good" data-mode="nearest">
        <div class="search"><span aria-hidden="true">&#9906;</span><input type="text" placeholder="Type a command or search..." aria-label="Search commands, nearest scrolling" autocomplete="off"></div>
        <div class="list" role="listbox" aria-label="Commands, nearest scrolling"></div>
        <div class="foot"><span>&uarr; &darr; Navigate</span><span>&#8629; Open</span><span>esc Close</span></div>
      </div>
      <div class="caption good"><span class="dot"></span>The list moves only at the edge</div>
      <code>row.scrollIntoView({ block: 'nearest' })</code>
    </section>
  </div>
  <div class="controls">
    <button type="button" id="up">&uarr; Previous</button>
    <button type="button" id="down">&darr; Next</button>
    <span class="hint">Typing filters both lists. The pointer only moves the highlight after the mouse itself moves.</span>
  </div>
</div>
<script>
  const commands = [
    ['Issues', [['New issue', 'C'], ['Assign to me', 'I'], ['Change status', 'S'], ['Set priority', 'P'], ['Add label', 'L'], ['Set due date', 'D']]],
    ['Issue', [['Move to project', 'P'], ['Copy issue link', ''], ['Copy branch name', ''], ['Duplicate', 'D'], ['Subscribe', 'S'], ['Snooze', 'H'], ['Open in new tab', '']]],
    ['Workspace', [['Go to inbox', ''], ['Go to my issues', ''], ['Go to projects', ''], ['Invite people', ''], ['Change theme', '']]]
  ];

  const panels = [...document.querySelectorAll('.panel')].map((panel, pi) => {
    const state = { panel, list: panel.querySelector('.list'), input: panel.querySelector('input'),
                    mode: panel.dataset.mode, items: [], index: 0, pointerMoved: false };
    panel.id = 'panel' + pi;
    return state;
  });

  function render(s) {
    const q = s.input.value.trim().toLowerCase();
    s.list.innerHTML = '';
    s.items = [];
    for (const [group, rows] of commands) {
      const shown = rows.filter(([name]) => name.toLowerCase().includes(q));
      if (!shown.length) continue;
      const g = document.createElement('div');
      g.className = 'group'; g.textContent = group;
      s.list.appendChild(g);
      for (const [name, key] of shown) {
        const r = document.createElement('div');
        r.className = 'row'; r.setAttribute('role', 'option'); r.id = s.panel.id + '-opt' + s.items.length;
        r.innerHTML = '<span class="ico" aria-hidden="true"></span><span></span>';
        r.children[1].textContent = name;
        if (key) { const k = document.createElement('span'); k.className = 'keys'; k.innerHTML = '<kbd></kbd>'; k.firstChild.textContent = key; r.appendChild(k); }
        const idx = s.items.length;
        r.addEventListener('mousemove', () => { if (s.pointerMoved) setIndex(s, idx, false); });
        s.list.appendChild(r);
        s.items.push(r);
      }
    }
    s.index = 0;
    paint(s);
  }

  function paint(s) {
    s.items.forEach((r, i) => r.setAttribute('aria-selected', i === s.index ? 'true' : 'false'));
    const active = s.items[s.index];
    if (s.input === document.activeElement || document.activeElement === document.body) {
      if (active) s.input.setAttribute('aria-activedescendant', active.id);
    }
  }

  function reveal(s) {
    const row = s.items[s.index];
    if (!row) return;
    // Default: block 'start' pins the row to the top, so the list slides on every press.
    // Nearest: scroll only when the row is outside the visible area, and only as far as needed.
    if (s.mode === 'nearest') row.scrollIntoView({ block: 'nearest' });
    else row.scrollIntoView();
  }

  function setIndex(s, i, scroll = true) {
    if (!s.items.length) return;
    s.index = (i + s.items.length) % s.items.length;
    paint(s);
    if (scroll) reveal(s);
  }

  function moveAll(delta) { panels.forEach(s => setIndex(s, s.index + delta)); }

  panels.forEach(s => {
    s.input.addEventListener('input', () => { render(s); s.list.scrollTop = 0; });
    s.list.addEventListener('mousemove', () => { s.pointerMoved = true; });
    render(s);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); panels.forEach(s => { s.pointerMoved = false; }); moveAll(1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); panels.forEach(s => { s.pointerMoved = false; }); moveAll(-1); }
  });
  document.getElementById('down').addEventListener('click', () => moveAll(1));
  document.getElementById('up').addEventListener('click', () => moveAll(-1));
</script>
</body>
</html>
```

In a real command menu there is only one list; use the `nearest` branch. If the menu has a sticky header or footer inside the scroll area, give the rows a matching `scroll-margin-block` so `nearest` does not leave the highlighted row tucked underneath it.

## Parameters to tune

- List height (264 px here): taller lists scroll less often with `nearest`; very short lists scroll almost every press, which is expected.
- `scroll-padding-block` (6 px): increase it to keep more context rows visible past the highlighted one.
- Wrap-around at the ends is optional; some menus stop at the first and last row instead.
- Filtering resets the selection to the first match and scrolls back to the top.

## Accessibility and reduced motion

- The list is a `role="listbox"` with `role="option"` rows, and the highlighted row is marked with `aria-selected="true"`. The search field can point to it with `aria-activedescendant`.
- Keep focus in the search field while arrow keys move the highlight, so typing and navigating work together.
- `scrollIntoView()` jumps instantly unless `behavior: 'smooth'` is passed. Instant scrolling is fine here and is also what reduced-motion users get; if you add smooth scrolling, switch it off under `prefers-reduced-motion: reduce`.
- Keep a visible focus outline on the search field and buttons.

## Performance notes

Scrolling happens only on key presses and only inside the list. Nothing runs between interactions. For very long lists, render only visible rows (virtualisation) and scroll by index instead of calling `scrollIntoView` on a row element.

## Source

- Original idea: [@gabriell_lab on X](https://x.com/gabriell_lab/status/2133562172168962364)
- This guide is an independent reimplementation; no repository was linked from the post.
