---
title: Two-way backspace
slug: two-way-backspace
summary: A backspace key that deletes on a tap and, when dragged left, previews a deletion that can be reduced by dragging back to the right before release.
pieces: D1229-M1
sources: https://x.com/peterdev934/status/2137511379162599801
credit: Idea from @peterdev934 on X. No source code was linked; this guide is an independent reimplementation in HTML, CSS and JavaScript written from the post and its video, not the original code.
requires: Pointer Events and Intl.Segmenter (with a fallback). No libraries.
---

# Two-way backspace

## What it looks like

A message composer sits above a keyboard row. Pressing and dragging the backspace key to the left expands that row into a track with tick marks. Characters before the caret turn red and are struck through, one step at a time. Dragging back to the right restores characters to the preview. Releasing commits the remaining deletion.

## When to use it

On-screen keyboards, chat composers and other touch text fields where deleting several words is common and overshooting is easy. Keep ordinary tapping so a single character is still quick to remove.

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
<title>Two-way backspace</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px;
         background: #f5f4ef; color: #171717; font: 16px/1.4 system-ui, sans-serif; }
  main { width: min(440px, 100%); }
  .composer { position: relative; margin-bottom: 16px; }
  input { width: 100%; padding: 14px 16px; border: 1px solid #ddd; border-radius: 14px;
          background: #fff; color: inherit; font: inherit; }
  #preview { position: absolute; inset: 0; padding: 14px 16px; border: 1px solid #ddd;
             border-radius: 14px; background: #fff; white-space: pre; overflow: hidden;
             pointer-events: none; display: none; }
  .composer.scrubbing #preview { display: block; }
  del { color: #d9534f; text-decoration-thickness: 1.5px; }
  .row { position: relative; height: 56px; display: flex; gap: 6px; padding: 6px;
         background: #e8e7e1; border-radius: 12px; }
  button { font: inherit; border: 0; border-radius: 8px; background: #fff; color: inherit;
           box-shadow: 0 1px 2px rgb(0 0 0 / .15); cursor: pointer; }
  #space { flex: 1; }
  #back { position: absolute; top: 6px; right: 6px; width: 64px; height: 44px; z-index: 2;
          touch-action: none; user-select: none; -webkit-user-select: none; cursor: ew-resize; }
  #space { margin-right: 70px; }
  #track { position: absolute; inset: 6px; display: none; border-radius: 8px; background: #dce8ff;
           background-image: repeating-linear-gradient(90deg, transparent 0 13px, #9db9ed 13px 14px);
           background-size: 100% 16px; background-repeat: no-repeat; background-position: center; }
  .row.scrubbing #track { display: block; }
  .row.scrubbing #space { visibility: hidden; }
  .row.scrubbing #back { background: #2878f0; color: #fff; }
  button:focus-visible, input:focus-visible { outline: 2px solid #2878f0; outline-offset: 2px; }
  .tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 14px; }
  #undo { padding: 8px 14px; }
  #status { margin: 0; color: #555; font-size: 14px; }
</style>
</head>
<body>
<main>
  <div class="composer" id="composer">
    <input id="text" aria-label="Message" value="See you Friday after work">
    <div id="preview" aria-hidden="true"></div>
  </div>
  <div class="row" id="row">
    <button id="space" type="button">space</button>
    <div id="track" aria-hidden="true"></div>
    <button id="back" type="button" aria-label="Backspace" aria-describedby="status">⌫</button>
  </div>
  <div class="tools">
    <p id="status" role="status">Tap to delete, or drag left and back right.</p>
    <button id="undo" type="button" disabled>Undo</button>
  </div>
</main>
<script>
  const STEP = 14;          // pixels of drag per deleted character
  const THRESHOLD = 6;      // movement before a press becomes a drag
  const $ = id => document.getElementById(id);
  const input = $('text'), back = $('back'), row = $('row');
  const composer = $('composer'), preview = $('preview'), status = $('status'), undo = $('undo');
  let drag = null, previous = null;

  function split(s) {
    if (window.Intl && Intl.Segmenter)
      return Array.from(new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(s), x => x.segment);
    return Array.from(s);
  }

  function snapshot() {
    const value = input.value;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? value.length;
    return {value, start, end, before: split(value.slice(0, start)), after: value.slice(end)};
  }

  function commit(s, count) {
    let kept = s.before;
    let changed = s.start !== s.end;
    if (count > 0) { kept = s.before.slice(0, Math.max(0, s.before.length - count)); changed = true; }
    if (!changed) return;
    previous = s.value;
    const left = kept.join('');
    input.value = left + s.after;
    input.setSelectionRange(left.length, left.length);
    undo.disabled = false;
    status.textContent = 'Deleted ' + (s.value.length - input.value.length) + ' character(s).';
  }

  function render() {
    const s = drag.s, n = drag.count;
    preview.replaceChildren();
    preview.append(document.createTextNode(s.before.slice(0, s.before.length - n).join('')));
    const del = document.createElement('del');
    del.textContent = s.before.slice(s.before.length - n).join('') + s.value.slice(s.start, s.end);
    preview.append(del, document.createTextNode(s.after));
    // Keep the deletion boundary visible in long messages.
    preview.scrollLeft = 0;
    const range = document.createRange();
    range.setStart(preview.firstChild, preview.firstChild.textContent.length);
    range.collapse(true);
    const x = range.getBoundingClientRect().left - preview.getBoundingClientRect().left;
    if (x > preview.clientWidth - 40) preview.scrollLeft = x - preview.clientWidth + 40;
  }

  function finish(apply) {
    if (!drag) return;
    const d = drag;
    drag = null;
    row.classList.remove('scrubbing');
    composer.classList.remove('scrubbing');
    back.style.transform = '';
    if (!apply) { status.textContent = 'Deletion cancelled.'; return; }
    if (d.moved) {
      if (d.count > 0 || d.s.start !== d.s.end) commit(d.s, d.count);
      else status.textContent = 'Nothing deleted.';
    } else {
      commit(d.s, d.s.start !== d.s.end ? 0 : 1);
    }
  }

  back.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag) return;
    e.preventDefault(); // preserve the input selection
    back.setPointerCapture(e.pointerId);
    drag = {id: e.pointerId, x: e.clientX, s: snapshot(), moved: false, count: 0};
  });
  back.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const max = Math.max(0, row.clientWidth - back.offsetWidth - 12);
    const dx = Math.max(-max, Math.min(0, e.clientX - drag.x));
    if (!drag.moved && Math.abs(e.clientX - drag.x) < THRESHOLD) return;
    drag.moved = true;
    drag.count = Math.min(drag.s.before.length, Math.floor(-dx / STEP));
    row.classList.add('scrubbing');
    composer.classList.add('scrubbing');
    back.style.transform = 'translateX(' + dx + 'px)';
    render();
  });
  back.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) finish(true); });
  back.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) finish(false); });
  back.addEventListener('lostpointercapture', () => { if (drag) finish(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && drag) finish(false); });

  // Keyboard and assistive-technology activation produce a click with detail 0.
  back.addEventListener('click', e => {
    if (e.detail !== 0) return;
    const s = snapshot();
    commit(s, s.start !== s.end ? 0 : 1);
  });
  $('space').addEventListener('pointerdown', e => e.preventDefault());
  $('space').addEventListener('click', () => {
    const s = snapshot();
    previous = s.value;
    input.setRangeText(' ', s.start, s.end, 'end');
    undo.disabled = false;
  });
  undo.addEventListener('click', () => {
    if (previous === null) return;
    input.value = previous;
    previous = null;
    undo.disabled = true;
    status.textContent = 'Text restored.';
  });
  input.addEventListener('input', () => { previous = null; undo.disabled = true; });
</script>
</body>
</html>
```

## Parameters to tune

- `STEP` (14 px): smaller values delete more characters over the same distance. On narrow screens, map the full track width to whole words instead of characters.
- `THRESHOLD` (6 px): increase it to make taps more forgiving.
- To delete by words, split the text with `Intl.Segmenter` and `granularity: "word"`, grouping spaces with the preceding word.
- On devices that support it, a short vibration at each step can make the ticks feel physical.

## Accessibility and reduced motion

- The backspace control is a native button. Enter or Space deletes one character, and the text input keeps its normal editing keys.
- Escape or a cancelled pointer discards the preview. An Undo button restores the last change.
- Deleted characters are marked with both colour and a strikethrough.
- The control has no time-based animation; all movement follows the pointer directly, so it also works with reduced motion.
- Provide a visible hint the first time, because the drag gesture is otherwise hidden.

## Performance notes

The text is segmented once at the start of a gesture. Each pointer move updates only the preview and the button's transform. Preview content is inserted as text nodes, never as HTML.

## Source

- Original idea: [@peterdev934 on X](https://x.com/peterdev934/status/2137511379162599801)
- This guide is an independent reimplementation; no repository was linked from the post.
