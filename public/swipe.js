/* Design Digest swipe review deck for report pages (daily and weekly).
   Loaded by report.js. Owner-only, like the heart buttons: visitors never see the launcher.
   Swipe left = Next, right = Heart, up = For site (owner). Tap = flip the card in 3D to its back
   face with the full piece; swipe sideways, pull down at the top, tap Flip back, or press
   Space/Enter/Esc to flip back. Undo restores the last card and its prior Heart / For site state.
   All state changes go through report.js (ddReport), so the report page underneath always shows
   the same Heart / For site state.
   v39: summary buttons fixed (the summary inherited pointer-events:none from the stacked-card rule),
   in-place 3D flip replaces the popup sheet, editorial facelift. */
(function () {
  "use strict";
  if (window.__ddSwipe) return;
  window.__ddSwipe = true;

  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var HEART_D = "M12 21s-6.7-4.35-9.33-8.22C1.04 10.4 1.2 7.1 3.4 5.4 5.3 3.9 8 4.15 9.7 6.1L12 8.6l2.3-2.5C16 4.15 18.7 3.9 20.6 5.4c2.2 1.7 2.36 5 0.73 7.38C18.7 16.65 12 21 12 21z";
  var ICON = {
    cards: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><rect x="7.5" y="3.5" width="12" height="15" rx="3" transform="rotate(8 13.5 11)"/><rect x="4" y="5.5" width="12" height="15" rx="3"/></svg>',
    undo: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M8.5 5.5 4.5 9.5l4 4"/><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>',
    heart: '<svg class="sw-heart-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="' + HEART_D + '"/></svg>',
    site: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    flip: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.6"/><path d="M20 4v4.6h-4.6"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.4"/><path d="M4 20v-4.6h4.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>'
  };
  var SLOP = 8;            /* movement before a press counts as a drag */
  var DIST = 125;          /* sideways commit distance, px (raised to max(115, width*0.34)) */
  var DIST_UP = 120;       /* upward commit distance, px */
  var VEL = 0.80;          /* flick must be brisk, px/ms */
  var FLICK_MIN = 58;      /* and already dragged at least this far */
  var FOLLOW = 0.85;       /* visual drag follows the finger with a little weight */
  var FLY_MS = 380;
  var FLIP_BACK_X = 55;    /* horizontal drag on the back face that flips back */
  var FLIP_BACK_Y = 60;    /* pull-down at scroll top that flips back */
  var FLICK = 0.45;        /* px/ms */

  function vibrate(p) { try { if (navigator && typeof navigator.vibrate === "function") navigator.vibrate(p); } catch (e) {} }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function report() { return window.ddReport; }
  function isOwner() {
    var r = report();
    if (r && r.isOwner) return r.isOwner();
    return !!(window.DDOwner && window.DDOwner.isOwner && window.DDOwner.isOwner());
  }
  function handleOf(author) {
    var a = String(author || "").trim();
    var m = a.match(/@[^\s(]+/);
    return m ? m[0] : a.replace(/\s*\([^)]*\)\s*$/, "");
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }

  /* ---- pieces from the report DOM -------------------------------------------------------- */
  function collectPieces() {
    return Array.prototype.map.call(document.querySelectorAll("article.piece[data-code]"), function (art) {
      var sec = art.closest("section.block");
      var h2 = sec && sec.querySelector("h2");
      var h3 = art.querySelector("h3");
      var fig = art.querySelector("figure");
      var img = fig && fig.querySelector("img, video");
      var take = art.querySelector(".takeaway");
      var src = "";
      if (img) src = img.getAttribute("data-src") || img.getAttribute("src") || "";
      var author = "";
      Array.prototype.forEach.call(art.querySelectorAll("dl.props > div"), function (d) {
        var dt = d.querySelector("dt");
        if (dt && /^\s*Author/i.test(dt.textContent)) { var dd = d.querySelector("dd"); author = dd ? dd.textContent.trim() : ""; }
      });
      return {
        code: art.dataset.code,
        id: art.id,
        article: art,
        section: h2 ? h2.textContent.trim() : "",
        title: h3 ? h3.textContent.trim() : art.dataset.code,
        src: src,
        ratio: img && img.getAttribute("width") && img.getAttribute("height") ? Number(img.getAttribute("width")) / Number(img.getAttribute("height")) : 0,
        takeaway: take ? take.textContent.replace(/^\s*What you learn\s*/i, "").trim() : "",
        author: author
      };
    });
  }

  /* ---- state ------------------------------------------------------------------------------ */
  var S = {
    open: false, pieces: [], index: 0, history: [],
    passHeart: {}, passSite: {},
    root: null, stage: null, cards: [], flipped: false,
    busy: false, lastFocus: null, scrollY: 0, launcher: null
  };

  /* ---- launcher --------------------------------------------------------------------------- */
  function ensureLauncher() {
    var mast = document.querySelector(".masthead");
    if (!mast || S.launcher) return;
    var pieces = collectPieces();
    if (!pieces.length) return;
    var row = el("div", "swipe-launch-row");
    var btn = el("button", "pill-link swipe-launch", ICON.cards + '<span>Swipe review</span><span class="swipe-launch-count">' + pieces.length + "</span>");
    btn.type = "button";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-label", "Swipe review: go through this edition's " + pieces.length + " pieces");
    btn.addEventListener("click", function () { open(); });
    row.appendChild(btn);
    mast.appendChild(row);
    S.launcher = btn;
  }

  /* ---- deck DOM --------------------------------------------------------------------------- */
  function buildRoot() {
    if (S.root) return;
    var root = el("div", "sw-root");
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "Swipe review");
    root.innerHTML =
      '<div class="sw-scrim" aria-hidden="true"></div>' +
      '<div class="sw-shell">' +
        '<div class="sw-top">' +
          '<span class="sw-progress" aria-live="polite"></span>' +
          '<div class="sw-track" aria-hidden="true"><span class="sw-track-fill"></span></div>' +
          '<button type="button" class="sw-pill sw-close">' + ICON.close + '<span>Close</span></button>' +
        '</div>' +
        '<div class="sw-stage"></div>' +
        '<div class="sw-actions" role="group" aria-label="Review actions">' +
          '<button type="button" class="sw-act sw-undo" data-act="undo" aria-label="Undo last swipe" title="Undo (Z)">' + ICON.undo + '</button>' +
          '<button type="button" class="sw-act sw-next" data-act="next" aria-label="Next, skip without changing" title="Next (Left arrow)">' + ICON.next + '</button>' +
          '<button type="button" class="sw-act sw-heart" data-act="heart" aria-label="Heart and go to next" title="Heart (Right arrow)">' + ICON.heart + '</button>' +
          '<button type="button" class="sw-act sw-site" data-act="site" aria-label="Mark for site and go to next" title="For site (Up arrow)">' + ICON.site + '</button>' +
          '<button type="button" class="sw-pill sw-flipback-bar" data-act="flipback">' + ICON.flip + '<span>Flip back</span></button>' +
        '</div>' +
        '<p class="sw-hint"></p>' +
      '</div>' +
      '<div class="sw-live" aria-live="polite"></div>';
    document.body.appendChild(root);
    S.root = root;
    S.stage = root.querySelector(".sw-stage");
    root.querySelector(".sw-close").addEventListener("click", close);
    root.querySelector(".sw-scrim").addEventListener("click", close);
    root.querySelectorAll("[data-act]").forEach(function (b) {
      b.addEventListener("click", function () {
        var a = b.dataset.act;
        if (a === "undo") undo();
        else if (a === "flipback") flipBack();
        else commit(a, null);
      });
    });
  }

  function backFaceHtml(piece) {
    var clone = piece.article.cloneNode(true);
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
    clone.querySelectorAll("button.heart, .save-msg").forEach(function (n) { n.remove(); });
    clone.querySelectorAll("img").forEach(function (img) {
      var src = img.getAttribute("data-src");
      if (src && img.getAttribute("src") !== src) img.setAttribute("src", src);
      img.loading = "eager";
      img.removeAttribute("data-src");
    });
    var holder = el("div");
    holder.appendChild(clone);
    return holder.innerHTML;
  }

  function cardFor(piece, depth) {
    var card = el("article", "sw-card");
    card.dataset.code = piece.code;
    card.dataset.depth = String(depth);
    var media = piece.src
      ? '<div class="sw-media' + (piece.ratio && piece.ratio < 1.15 ? " is-tall" : "") + '"><img src="' + piece.src + '" alt="" decoding="async" draggable="false"></div>'
      : '<div class="sw-media sw-media-empty" aria-hidden="true"></div>';
    var front =
      '<div class="sw-face sw-front">' +
        media +
        '<div class="sw-body">' +
          '<p class="sw-meta">' +
            (piece.section ? '<span class="sw-sec">' + escapeHtml(piece.section) + "</span>" : "") +
            (handleOf(piece.author) ? '<span class="sw-author">' + escapeHtml(handleOf(piece.author)) + "</span>" : "") +
          "</p>" +
          '<h3 class="sw-title">' + escapeHtml(piece.title) + "</h3>" +
          (piece.takeaway ? '<p class="sw-excerpt">' + escapeHtml(piece.takeaway) + "</p>" : "") +
        "</div>" +
        '<div class="sw-foot">' +
          '<span class="sw-state" hidden></span>' +
          '<span class="sw-flip-hint" aria-hidden="true">' + ICON.flip + '</span>' +
        "</div>" +
        '<div class="sw-stamps" aria-hidden="true">' +
          '<span class="sw-stamp sw-stamp-next">Next</span>' +
          '<span class="sw-stamp sw-stamp-heart">' + ICON.heart + 'Heart</span>' +
          '<span class="sw-stamp sw-stamp-site">' + ICON.site + 'For site</span>' +
        "</div>" +
      "</div>";
    var back =
      '<div class="sw-face sw-back" aria-hidden="true">' +
        '<div class="sw-back-bar">' +
          '<span class="sw-back-id"><span class="sw-code">' + escapeHtml(piece.code) + "</span>" +
            (piece.section ? '<span class="sw-sec">' + escapeHtml(piece.section) + "</span>" : "") + "</span>" +
          '<button type="button" class="sw-pill sw-flipback" tabindex="-1">' + ICON.flip + "<span>Flip back</span></button>" +
        "</div>" +
        '<div class="sw-back-scroll">' + backFaceHtml(piece) + "</div>" +
        '<p class="sw-back-hint" aria-hidden="true">Swipe sideways or pull down to flip back</p>' +
      "</div>";
    card.innerHTML = '<div class="sw-flip-stage"><div class="sw-flip">' + front + back + "</div></div>";
    paintState(card, piece.code);
    return card;
  }

  function paintState(card, code) {
    var r = report();
    var st = card.querySelector(".sw-state");
    if (!st || !r) return;
    var liked = r.isLiked(code), ad = r.isAdopted(code);
    card.classList.toggle("is-liked", liked);
    card.classList.toggle("is-adopted", ad);
    st.textContent = ad ? "For site" : liked ? "Hearted" : "";
    st.hidden = !st.textContent;
  }

  function depthStyle(card, depth, t) {
    /* depth 0 = top; t (0..1) = progress of the top card toward leaving, which pulls the cards behind forward */
    var d = Math.max(0, depth - t);
    var scale = 1 - 0.045 * d;
    var y = 13 * d;
    var op = d <= 2.2 ? 1 : 0;
    card.style.transform = "translate3d(0," + y.toFixed(2) + "px,0) scale(" + scale.toFixed(4) + ")";
    card.style.opacity = op.toFixed(3);
    card.style.zIndex = String(10 - depth);
    card.style.setProperty("--depth", d.toFixed(3));
  }

  function renderStack(enterFrom) {
    var stage = S.stage;
    setFlipped(false, true);
    Array.prototype.slice.call(stage.querySelectorAll(".sw-card, .sw-summary")).forEach(function (n) { n.remove(); });
    S.cards = [];
    var total = S.pieces.length;
    updateChrome();
    if (S.index >= total) { renderSummary(); return; }
    for (var depth = 2; depth >= 0; depth--) {
      var piece = S.pieces[S.index + depth];
      if (!piece) continue;
      var card = cardFor(piece, depth);
      stage.appendChild(card);
      depthStyle(card, depth, 0);
      card.classList.toggle("is-top", depth === 0);
      card.setAttribute("aria-hidden", depth === 0 ? "false" : "true");
      if (depth === 0) { card.tabIndex = 0; bindDrag(card); bindBack(card); }
      S.cards[depth] = card;
    }
    if (enterFrom && S.cards[0] && !reduce.matches) {
      var top = S.cards[0];
      top.style.transition = "none";
      top.style.transform = enterFrom;
      top.style.opacity = "0.2";
      void top.offsetWidth;
      top.style.transition = "";
      top.classList.add("is-returning");
      top.style.transform = "translate3d(0,0,0) rotate(0deg)";
      top.style.opacity = "1";
      setTimeout(function () { top.classList.remove("is-returning"); }, 520);
    }
  }

  function renderSummary() {
    var reviewed = S.history.length;
    var hearted = 0, site = 0, skipped = 0;
    S.history.forEach(function (h) {
      if (h.action === "site") { site++; hearted++; }
      else if (h.action === "heart") hearted++;
      else skipped++;
    });
    var box = el("div", "sw-card sw-summary");
    box.innerHTML =
      '<div class="sw-summary-inner">' +
        '<span class="sw-summary-mark" aria-hidden="true">' + ICON.check + "</span>" +
        '<p class="sw-summary-kicker">Review complete</p>' +
        '<h3 class="sw-summary-title">' + reviewed + " of " + S.pieces.length + " reviewed</h3>" +
        '<dl class="sw-tally">' +
          '<div class="sw-tally-heart"><dt>Hearted</dt><dd>' + hearted + "</dd></div>" +
          (isOwner() ? '<div class="sw-tally-site"><dt>For site</dt><dd>' + site + "</dd></div>" : "") +
          '<div class="sw-tally-skip"><dt>Skipped</dt><dd>' + skipped + "</dd></div>" +
        "</dl>" +
        '<div class="sw-summary-actions">' +
          '<button type="button" class="sw-pill sw-pill-strong" data-sum="back">Back to report</button>' +
          '<button type="button" class="sw-pill" data-sum="again">' + ICON.flip + '<span>Review again</span></button>' +
          '<button type="button" class="sw-pill" data-sum="undo">' + ICON.undo + '<span>Undo last</span></button>' +
        "</div>" +
      "</div>";
    if (!S.history.length) box.querySelector('[data-sum="undo"]').hidden = true;
    box.querySelector('[data-sum="undo"]').addEventListener("click", undo);
    box.querySelector('[data-sum="again"]').addEventListener("click", function () {
      S.index = 0; S.history = []; S.passHeart = {}; S.passSite = {};
      renderStack();
      focusTop();
    });
    box.querySelector('[data-sum="back"]').addEventListener("click", close);
    S.stage.appendChild(box);
    box.querySelector('[data-sum="back"]').focus({ preventScroll: true });
  }

  function updateChrome() {
    var total = S.pieces.length;
    var shown = Math.min(S.index + 1, total);
    S.root.querySelector(".sw-progress").textContent = S.index >= total ? total + " / " + total : shown + " / " + total;
    S.root.querySelector(".sw-track-fill").style.transform = "scaleX(" + (total ? Math.min(total, S.index + 1) / total : 0).toFixed(4) + ")";
    var done = S.index >= total;
    S.root.querySelectorAll(".sw-act").forEach(function (b) {
      if (b.dataset.act === "undo") b.disabled = !S.history.length;
      else b.disabled = done;
    });
    S.root.classList.toggle("is-owner", isOwner());
    S.root.classList.toggle("is-done", done);
    updateHint();
  }

  function updateHint() {
    var hint = S.root.querySelector(".sw-hint");
    var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    hint.textContent = "";
    hint.hidden = true;
  }

  function focusTop() {
    var t = S.cards[0];
    if (t) { try { t.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ---- flip ------------------------------------------------------------------------------- */
  function flipEl(card) { return card && card.querySelector(".sw-flip"); }

  /* Drop any inline flip transform/transition so the card can only rest at 0deg or 180deg. */
  function healFlip(card) {
    if (!card) card = S.cards && S.cards[0];
    if (!card) return;
    var f = flipEl(card);
    card.classList.remove("is-flipping-drag");
    card.style.setProperty("--flip-p", "0");
    if (!f) return;
    if (f.style.transform || f.style.transition === "none") {
      f.style.transition = "";
      f.style.transform = "";
    }
  }

  function scheduleFlipHeal(card) {
    clearTimeout(S.flipHeal);
    S.flipHeal = setTimeout(function () {
      var c = card || (S.cards && S.cards[0]);
      if (!c || c.classList.contains("is-flipping-drag") || c.classList.contains("is-unwinding")) return;
      healFlip(c);
    }, 580);
  }

  function setFlipped(on, instant) {
    var card = S.cards[0];
    S.flipped = !!on && !!card;
    if (S.root) S.root.classList.toggle("is-flipped", S.flipped);
    if (!card) return;
    var f = flipEl(card);
    f.style.transition = instant || reduce.matches ? "none" : "";
    f.style.transform = "";
    card.classList.toggle("is-flipped", S.flipped);
    card.classList.remove("is-flipping-drag");
    scheduleFlipHeal(card);
    var back = card.querySelector(".sw-back"), front = card.querySelector(".sw-front");
    back.setAttribute("aria-hidden", S.flipped ? "false" : "true");
    front.setAttribute("aria-hidden", S.flipped ? "true" : "false");
    var fb = back.querySelector(".sw-flipback");
    if (fb) fb.tabIndex = S.flipped ? 0 : -1;
    if (instant) { void f.offsetWidth; f.style.transition = ""; }
  }

  function flipToBack() {
    var card = S.cards[0];
    if (!S.open || S.busy || S.flipped || !card || S.index >= S.pieces.length) return;
    setFlipped(true);
    vibrate(6);
    var p = current();
    if (p) S.root.querySelector(".sw-live").textContent = "Showing details for " + p.title;
    updateHint();
  }


  /* Rightward flip-back continues 180 -> 360, then snaps to 0 with no transition so the front face does not jump. */
  function finishFlipForward(card, f) {
    S.flipped = false;
    if (S.root) S.root.classList.remove("is-flipped");
    card.classList.add("is-unwinding");
    card.classList.remove("is-flipped");
    f.style.transition = "";
    f.style.transform = "rotateY(360deg)";
    var back = card.querySelector(".sw-back"), front = card.querySelector(".sw-front");
    if (back) back.setAttribute("aria-hidden", "true");
    if (front) front.setAttribute("aria-hidden", "false");
    var fb = back && back.querySelector(".sw-flipback");
    if (fb) fb.tabIndex = -1;
    updateHint();
    clearTimeout(S.flipHeal);
    S.flipHeal = setTimeout(function () {
      f.style.transition = "none";
      f.style.transform = "";
      card.classList.remove("is-unwinding");
      void f.offsetWidth;
      f.style.transition = "";
    }, 560);
  }

  function flipBack() {
    if (!S.flipped) return;
    var card = S.cards[0];
    setFlipped(false);
    vibrate(6);
    updateHint();
    if (card) { try { card.focus({ preventScroll: true }); } catch (e) {} }
  }

  function toggleFlip() { if (S.flipped) flipBack(); else flipToBack(); }

  /* Back face gestures: horizontal drag rotates the card back toward the front; pulling down at the
     top of the scrolled content does the same. Vertical drags otherwise scroll the content. */
  function bindBack(card) {
    var back = card.querySelector(".sw-back");
    var scroll = card.querySelector(".sw-back-scroll");
    var f = flipEl(card);
    var pid = null, sx = 0, sy = 0, axis = null, fromTop = false, samples = [], progress = 0, sign = 1, horiz = false;
    back.querySelector(".sw-flipback").addEventListener("click", function (ev) { ev.stopPropagation(); flipBack(); });

    function setAngle(p) {
      progress = clamp(p, 0, 1);
      /* Dragging right swings the visible back face right (180 -> 360); dragging left swings it left (180 -> 0). */
      f.style.transform = "rotateY(" + (180 + 180 * progress * (sign || 1)).toFixed(2) + "deg)";
      card.style.setProperty("--flip-p", progress.toFixed(3));
    }
    function settle(toFront) {
      var continueRight = toFront && horiz && sign > 0 && progress > 0.02;
      card.classList.remove("is-flipping-drag");
      card.style.setProperty("--flip-p", "0");
      if (continueRight && !reduce.matches) {
        finishFlipForward(card, f);
        return;
      }
      f.style.transition = "";
      f.style.transform = "";
      if (toFront) flipBack();
      else healFlip(card);
    }
    back.addEventListener("pointerdown", function (ev) {
      if (!S.flipped || pid !== null || (ev.pointerType === "mouse" && ev.button !== 0)) return;
      if (ev.target.closest && ev.target.closest("button, a")) return;
      pid = ev.pointerId; sx = ev.clientX; sy = ev.clientY; axis = null;
      fromTop = scroll.scrollTop <= 0;
      samples = [{ t: performance.now(), x: sx, y: sy }];
    });
    back.addEventListener("pointermove", function (ev) {
      if (pid === null || ev.pointerId !== pid) return;
      var dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!axis) {
        if (dx * dx + dy * dy < SLOP * SLOP) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.15) axis = "x";
        else if (dy > 0 && fromTop && scroll.scrollTop <= 0 && Math.abs(dy) > Math.abs(dx) * 1.15) axis = "y";
        else { axis = "scroll"; }
        if (axis === "x" || axis === "y") {
          card.classList.add("is-flipping-drag");
          f.style.transition = "none";
          try { back.setPointerCapture(pid); } catch (e) {}
        }
      }
      if (axis !== "x" && axis !== "y") return;
      ev.preventDefault();
      var now = performance.now();
      samples.push({ t: now, x: ev.clientX, y: ev.clientY });
      while (samples.length > 2 && now - samples[0].t > 90) samples.shift();
      var w = card.offsetWidth || 360;
      if (axis === "x") { horiz = true; sign = dx >= 0 ? 1 : -1; setAngle(Math.abs(dx) / (w * 0.62)); }
      else { horiz = false; sign = -1; setAngle(Math.max(0, dy) / (w * 0.7)); }
    }, { passive: false });
    function end(ev, cancelled) {
      if (pid === null || (ev && ev.pointerId !== pid)) return;
      var wasAxis = axis;
      pid = null;
      if (wasAxis !== "x" && wasAxis !== "y") { axis = null; return; }
      var dx = (ev ? ev.clientX : sx) - sx, dy = (ev ? ev.clientY : sy) - sy;
      var a = samples[0], b = samples[samples.length - 1];
      var dt = Math.max(1, b.t - a.t);
      var v = wasAxis === "x" ? Math.abs(b.x - a.x) / dt : (b.y - a.y) / dt;
      var dist = wasAxis === "x" ? Math.abs(dx) : dy;
      var threshold = wasAxis === "x" ? FLIP_BACK_X : FLIP_BACK_Y;
      axis = null;
      settle(!cancelled && (dist > threshold || (v > FLICK && dist > 24) || progress > 0.5));
    }
    back.addEventListener("pointerup", function (ev) { end(ev, false); });
    back.addEventListener("pointercancel", function (ev) {
      /* Touch scrolling cancels the pointer stream; the touch handlers below keep the pull-down.
         A sideways flip-back drag has no touch fallback, so a cancel must settle the angle
         instead of leaving the inline rotateY frozen mid-flip. */
      if (ev.pointerType === "touch") {
        if (touchPull) { pid = null; return; }
        if (axis === "y") { pid = null; return; }
        if (axis === "x" || card.classList.contains("is-flipping-drag")) {
          pid = null;
          axis = null;
          settle(progress >= 0.5);
          return;
        }
        pid = null; axis = null;
        healFlip(card);
        return;
      }
      if (touchPull) return;
      end(ev, true);
    });

    /* Pull down at the top: on touch, the browser claims the vertical pan (touch-action: pan-y)
       and cancels pointer events, so track that gesture with touch events instead. */
    var touchPull = false, tStartScroll = 0, tLastY = 0, tAxis = null, tFromTop = false, tSX = 0, tSY = 0;
    back.addEventListener("touchstart", function (ev) {
      if (!S.flipped || ev.touches.length !== 1) return;
      if (ev.target.closest && ev.target.closest("button, a")) return;
      var t = ev.touches[0];
      tSX = t.clientX; tSY = t.clientY; tLastY = t.clientY;
      tFromTop = scroll.scrollTop <= 0; tStartScroll = scroll.scrollTop;
      tAxis = null; touchPull = false;
    }, { passive: true });
    back.addEventListener("touchmove", function (ev) {
      if (!S.flipped || ev.touches.length !== 1) return;
      var t = ev.touches[0];
      var dx = t.clientX - tSX, dy = t.clientY - tSY;
      if (!tAxis) {
        if (dx * dx + dy * dy < SLOP * SLOP) return;
        if (dy > 0 && tFromTop && scroll.scrollTop <= 0 && Math.abs(dy) > Math.abs(dx) * 1.15) tAxis = "y";
        else tAxis = "other";
        if (tAxis === "y") {
          touchPull = true;
          pid = null; axis = null;
          card.classList.add("is-flipping-drag");
          f.style.transition = "none";
          samples = [{ t: performance.now(), x: tSX, y: tSY }];
        }
      }
      if (tAxis !== "y") return;
      if (ev.cancelable) ev.preventDefault();
      var now = performance.now();
      samples.push({ t: now, x: t.clientX, y: t.clientY });
      while (samples.length > 2 && now - samples[0].t > 90) samples.shift();
      horiz = false; sign = -1;
      setAngle(Math.max(0, dy) / ((card.offsetWidth || 360) * 0.7));
      tLastY = t.clientY;
    }, { passive: false });
    function touchEnd(ev) {
      if (!touchPull) { tAxis = null; return; }
      touchPull = false;
      var t = (ev.changedTouches && ev.changedTouches[0]) || { clientX: tSX, clientY: tLastY };
      var dy = t.clientY - tSY;
      var a = samples[0], b = samples[samples.length - 1];
      var dt = Math.max(1, b.t - a.t);
      var v = (b.y - a.y) / dt;
      tAxis = null;
      settle(dy > FLIP_BACK_Y || (v > FLICK && dy > 24) || progress > 0.5);
    }
    back.addEventListener("touchend", touchEnd);
    back.addEventListener("touchcancel", function () {
      if (!touchPull) {
        tAxis = null;
        if (axis === "x" || card.classList.contains("is-flipping-drag") || f.style.transform) {
          pid = null; axis = null;
          settle(progress >= 0.5);
        } else {
          healFlip(card);
        }
        return;
      }
      touchPull = false; tAxis = null;
      settle(progress >= 0.5);
    });
    back.addEventListener("dragstart", function (ev) { ev.preventDefault(); });
  }

  /* ---- open / close ----------------------------------------------------------------------- */
  function lockScroll(on) {
    var html = document.documentElement;
    if (on) {
      S.scrollY = window.scrollY || window.pageYOffset || 0;
      html.classList.add("sw-locked");
    } else {
      html.classList.remove("sw-locked");
      window.scrollTo(0, S.scrollY);
    }
  }

  function open() {
    if (S.open || !report()) return;
    buildRoot();
    S.pieces = collectPieces();
    if (!S.pieces.length) return;
    S.open = true;
    S.index = 0; S.history = []; S.passHeart = {}; S.passSite = {};
    S.lastFocus = document.activeElement;
    S.root.hidden = false;
    lockScroll(true);
    renderStack();
    if (!reduce.matches) {
      S.root.classList.remove("is-in");
      void S.root.offsetWidth;
      S.root.classList.add("is-in");
    }
    focusTop();
  }

  function close() {
    if (!S.open) return;
    if (S.flipped) setFlipped(false, true);
    S.open = false;
    S.root.hidden = true;
    S.root.classList.remove("is-in");
    lockScroll(false);
    if (report() && report().refresh) report().refresh();
    var back = S.lastFocus && document.contains(S.lastFocus) ? S.lastFocus : S.launcher;
    if (back) { try { back.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ---- actions ---------------------------------------------------------------------------- */
  function current() { return S.pieces[S.index]; }

  function flyVector(action, release) {
    var w = window.innerWidth, h = window.innerHeight;
    var vx = release ? release.vx : 0, vy = release ? release.vy : 0;
    if (action === "next") return { x: -(w + 180), y: (release ? release.dy : 0) + vy * 120, r: -22 };
    if (action === "heart") return { x: w + 180, y: (release ? release.dy : 0) + vy * 120, r: 22 };
    return { x: (release ? release.dx : 0) + vx * 120, y: -(h + 160), r: release ? clamp(release.dx * 0.04, -10, 10) : 0 };
  }

  function commit(action, release) {
    if (!S.open || S.busy || S.flipped) return;
    var piece = current();
    if (!piece) return;
    if (action === "site" && !isOwner()) return;
    var r = report();
    var entry = { code: piece.code, index: S.index, action: action, prevLiked: r.isLiked(piece.code), prevAdopted: r.isAdopted(piece.code), likedChanged: false, adoptedChanged: false };
    S.history.push(entry);
    if (action === "heart") {
      S.passHeart[piece.code] = true;
      if (!entry.prevLiked) {
        entry.likedChanged = true;
        entry.job = r.setLiked(piece.code, true).then(function (ok) { if (!ok) entry.likedChanged = false; afterStateChange(piece.code); });
      }
    } else if (action === "site") {
      S.passSite[piece.code] = true;
      S.passHeart[piece.code] = true;
      if (!entry.prevAdopted) {
        entry.adoptedChanged = true;
        if (!entry.prevLiked) entry.likedChanged = true;
        entry.job = r.setAdopted(piece.code, true).then(function () { afterStateChange(piece.code); });
      }
    }
    if (action !== "next") vibrate(action === "site" ? [10, 30, 14] : 12); else vibrate(6);
    announce(action, piece);
    var top = S.cards[0];
    var v = flyVector(action, release);
    S.index++;
    S.busy = true;
    var exit = { node: top, anim: null, timer: 0, done: false };
    var finish = function () {
      if (exit.done) return;
      exit.done = true;
      clearTimeout(exit.timer);
      if (exit.anim) { try { exit.anim.cancel(); } catch (e) {} }
      if (top && top.parentNode) top.remove();
      if (S.exit === exit) S.exit = null;
      S.busy = false;
      if (!S.open) return;
      renderStack();
      if (S.index < S.pieces.length) focusTop();
    };
    exit.finish = finish;
    if (!top || reduce.matches || !top.animate) { finish(); return; }
    S.exit = exit;
    for (var d = 1; d < S.cards.length; d++) {
      if (!S.cards[d]) continue;
      S.cards[d].classList.add("is-settling");
      depthStyle(S.cards[d], d - 1, 0);
    }
    /* Keep the committed card alive above the stack while it flies off, then drop it. */
    var from = getComputedStyle(top).transform;
    if (!from || from === "none") from = "translate3d(0px, 0px, 0px)";
    top.classList.remove("is-top", "is-dragging", "is-armed");
    top.classList.add("is-exiting");
    top.style.transition = "none";
    top.style.zIndex = "40";
    top.style.pointerEvents = "none";
    top.setAttribute("aria-hidden", "true");
    var to = "translate3d(" + v.x.toFixed(1) + "px," + v.y.toFixed(1) + "px,0) rotate(" + v.r.toFixed(2) + "deg)";
    exit.anim = top.animate([
      { transform: from, opacity: 1, offset: 0 },
      { opacity: 1, offset: 0.65 },
      { transform: to, opacity: 0, offset: 1 }
    ], { duration: FLY_MS, easing: "cubic-bezier(0.22, 0.68, 0.3, 1)", fill: "forwards" });
    exit.anim.onfinish = finish;
    exit.timer = setTimeout(finish, 480);
  }

  function afterStateChange(code) {
    if (!S.open) return;
    S.cards.forEach(function (c) { if (c && c.dataset.code === code) paintState(c, code); });
  }

  function announce(action, piece) {
    var live = S.root.querySelector(".sw-live");
    live.textContent = (action === "heart" ? "Hearted " : action === "site" ? "Marked for site " : "Skipped ") + piece.title;
  }

  function undo() {
    if (S.open && S.exit && !S.exit.done) S.exit.finish();
    if (!S.open || S.busy || S.flipped || !S.history.length) return;
    var entry = S.history.pop();
    var r = report();
    delete S.passHeart[entry.code];
    delete S.passSite[entry.code];
    S.history.forEach(function (h) {
      if (h.code !== entry.code) return;
      if (h.action === "heart" || h.action === "site") S.passHeart[entry.code] = true;
      if (h.action === "site") S.passSite[entry.code] = true;
    });
    /* state reverts on screen at once; the saves themselves stay ordered per piece in report.js */
    var step = Promise.resolve();
    if (entry.adoptedChanged && r.isAdopted(entry.code) !== entry.prevAdopted) step = r.setAdopted(entry.code, entry.prevAdopted);
    step.then(function () {
      if (entry.likedChanged && r.isLiked(entry.code) !== entry.prevLiked) return r.setLiked(entry.code, entry.prevLiked);
    }).then(function () { afterStateChange(entry.code); });
    S.index = entry.index;
    var from = { next: "translate3d(-60%, 4%, 0) rotate(-14deg)", heart: "translate3d(60%, 4%, 0) rotate(14deg)", site: "translate3d(0, -50%, 0) rotate(0deg)" }[entry.action];
    renderStack(from);
    focusTop();
    S.root.querySelector(".sw-live").textContent = "Undid " + entry.action + " on " + entry.code;
  }

  /* ---- drag (front face) ------------------------------------------------------------------ */
  function sideDist(card) {
    var w = (card && card.offsetWidth) || 340;
    return Math.max(DIST, Math.max(115, w * 0.34));
  }
  function upDist(card) {
    var w = (card && card.offsetWidth) || 340;
    return Math.max(DIST_UP, Math.max(115, w * 0.34) - 5);
  }

  function decide(dx, dy, vx, vy, card) {
    var D = sideDist(card), U = upDist(card);
    var owner = isOwner();
    var up = -dy, upV = -vy;
    var ax = Math.abs(dx), ay = Math.abs(dy);
    /* Same commit distance and a similarly wide direction cone for up, left and right.
       Up used to need a stricter near-vertical cone (up > |dx| * 1.1) than sideways swipes. */
    var upIntent = owner && up > 0 && up >= ax * 0.8;
    var sideIntent = ax >= ay * 0.8 || !owner;
    if (upIntent && up >= ax && (up > U || (upV > VEL && up > FLICK_MIN))) return "site";
    if (sideIntent && ax >= up) {
      if (dx > D || (vx > VEL && dx > FLICK_MIN)) return "heart";
      if (dx < -D || (vx < -VEL && dx < -FLICK_MIN)) return "next";
    }
    if (upIntent && (up > U || (upV > VEL && up > FLICK_MIN))) return "site";
    if (sideIntent) {
      if (dx > D || (vx > VEL && dx > FLICK_MIN)) return "heart";
      if (dx < -D || (vx < -VEL && dx < -FLICK_MIN)) return "next";
    }
    return null;
  }

  function paintDrag(card, dx, dy) {
    var rot = clamp(dx * 0.04, -12, 12);
    var fx = dx * FOLLOW, fy = dy * FOLLOW;
    card.style.transform = "translate3d(" + fx.toFixed(1) + "px," + fy.toFixed(1) + "px,0) rotate(" + rot.toFixed(2) + "deg)";
    var owner = isOwner();
    var D = sideDist(card), U = upDist(card);
    /* Site stamp ramps in from the first ~16px of upward travel, matching the side stamps. */
    var pSite = owner && dy < 0 ? clamp((-dy - 6) / (U * 0.7), 0, 1.25) : 0;
    var pHeart = dx > 0 ? clamp(dx / D, 0, 1.25) : 0;
    var pNext = dx < 0 ? clamp(-dx / D, 0, 1.25) : 0;
    if (pSite > 0 && -dy >= Math.abs(dx) * 0.8) { pHeart = 0; pNext = 0; }
    else { pSite = 0; }
    card.style.setProperty("--p-heart", pHeart.toFixed(3));
    card.style.setProperty("--p-next", pNext.toFixed(3));
    card.style.setProperty("--p-site", pSite.toFixed(3));
    var crossed = (pSite > 0 && -dy > U) || (pHeart > 0 && dx > D && dx >= -dy * 0.8) || (pNext > 0 && -dx > D && -dx >= -dy * 0.8);
    if (crossed && !card.classList.contains("is-armed")) { card.classList.add("is-armed"); vibrate(8); }
    else if (!crossed && card.classList.contains("is-armed")) card.classList.remove("is-armed");
    var t = clamp(Math.max(pHeart, pNext, pSite), 0, 1);
    for (var d = 1; d < S.cards.length; d++) if (S.cards[d]) depthStyle(S.cards[d], d, t);
  }

  function clearDragPaint(card) {
    card.style.setProperty("--p-heart", "0");
    card.style.setProperty("--p-next", "0");
    card.style.setProperty("--p-site", "0");
    card.classList.remove("is-armed");
  }

  function bindDrag(card) {
    var pid = null, sx = 0, sy = 0, dx = 0, dy = 0, dragging = false, samples = [], startT = 0;
    card.addEventListener("pointerdown", function (ev) {
      if (S.busy || S.flipped || pid !== null || (ev.pointerType === "mouse" && ev.button !== 0)) return;
      pid = ev.pointerId; sx = ev.clientX; sy = ev.clientY; dx = 0; dy = 0; dragging = false;
      startT = performance.now();
      samples = [{ t: startT, x: sx, y: sy }];
      try { card.setPointerCapture(pid); } catch (e) {}
    });
    card.addEventListener("pointermove", function (ev) {
      if (pid === null || ev.pointerId !== pid) return;
      dx = ev.clientX - sx; dy = ev.clientY - sy;
      if (!dragging && dx * dx + dy * dy > SLOP * SLOP) {
        dragging = true;
        card.classList.add("is-dragging");
        for (var d = 1; d < S.cards.length; d++) if (S.cards[d]) S.cards[d].classList.add("is-following");
      }
      if (!dragging) return;
      ev.preventDefault();
      var now = performance.now();
      samples.push({ t: now, x: ev.clientX, y: ev.clientY });
      while (samples.length > 2 && now - samples[0].t > 90) samples.shift();
      paintDrag(card, dx, dy);
    });
    function release(ev, cancelled) {
      if (pid === null || (ev && ev.pointerId !== pid)) return;
      pid = null;
      var wasDrag = dragging;
      dragging = false;
      card.classList.remove("is-dragging");
      for (var d = 1; d < S.cards.length; d++) if (S.cards[d]) S.cards[d].classList.remove("is-following");
      if (!wasDrag) {
        if (!cancelled && performance.now() - startT < 600) flipToBack();
        return;
      }
      var a = samples[0], b = samples[samples.length - 1];
      var dt = Math.max(1, b.t - a.t);
      var vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
      var action = cancelled ? null : decide(dx, dy, vx, vy, card);
      if (action) {
        clearDragPaint(card);
        commit(action, { dx: dx, dy: dy, vx: vx, vy: vy });
        return;
      }
      clearDragPaint(card);
      if (reduce.matches) card.style.transform = "translate3d(0,0,0)";
      else {
        card.classList.add("is-snapping");
        card.style.transform = "translate3d(0,0,0) rotate(0deg)";
        setTimeout(function () { card.classList.remove("is-snapping"); }, 560);
      }
      for (var k = 1; k < S.cards.length; k++) {
        if (!S.cards[k]) continue;
        S.cards[k].classList.add("is-settling");
        depthStyle(S.cards[k], k, 0);
      }
    }
    card.addEventListener("pointerup", function (ev) { release(ev, false); });
    /* iOS can cancel the pointer stream mid-gesture (vertical pans especially) while the
       finger is still down. Keep the drag alive on touch events and decide on touch end. */
    var touchHeld = false;
    card.addEventListener("touchstart", function (ev) {
      if (ev.touches.length === 1) touchHeld = true;
    }, { passive: true });
    card.addEventListener("touchmove", function (ev) {
      if (!touchHeld || pid === null || ev.touches.length !== 1) return;
      if (ev.cancelable) ev.preventDefault();
      var t = ev.touches[0];
      dx = t.clientX - sx; dy = t.clientY - sy;
      if (!dragging && dx * dx + dy * dy > SLOP * SLOP) {
        dragging = true;
        card.classList.add("is-dragging");
        for (var d = 1; d < S.cards.length; d++) if (S.cards[d]) S.cards[d].classList.add("is-following");
      }
      if (!dragging) return;
      samples.push({ t: performance.now(), x: t.clientX, y: t.clientY });
      paintDrag(card, dx, dy);
    }, { passive: false });
    function touchFinish(ev, cancelled) {
      touchHeld = false;
      if (pid === null) return;
      var t = ev.changedTouches && ev.changedTouches[0];
      if (t) {
        dx = t.clientX - sx; dy = t.clientY - sy;
        samples.push({ t: performance.now(), x: t.clientX, y: t.clientY });
      }
      release({ pointerId: pid }, cancelled);
    }
    card.addEventListener("touchend", function (ev) { touchFinish(ev, false); });
    card.addEventListener("touchcancel", function (ev) { touchFinish(ev, false); });
    card.addEventListener("pointercancel", function (ev) {
      if (ev.pointerType === "touch" && touchHeld && pid !== null) return;
      release(ev, true);
    });
    card.addEventListener("lostpointercapture", function (ev) {
      if (ev.pointerType === "touch" && touchHeld && pid !== null) return;
      if (pid !== null) release(ev, true);
    });
    card.addEventListener("dragstart", function (ev) { ev.preventDefault(); });
  }

  /* ---- keyboard --------------------------------------------------------------------------- */
  document.addEventListener("keydown", function (ev) {
    if (!S.open) return;
    if (ev.key === "Escape") { ev.preventDefault(); if (S.flipped) flipBack(); else close(); return; }
    if (ev.key === "Tab") {
      var scope = S.root;
      var f = Array.prototype.filter.call(scope.querySelectorAll('button:not([disabled]), a[href], [tabindex="0"]'), function (n) {
        if (n.offsetParent === null && getComputedStyle(n).position !== "fixed") return false;
        if (n.closest('[aria-hidden="true"]')) return false;
        return true;
      });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && (document.activeElement === first || !scope.contains(document.activeElement))) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && (document.activeElement === last || !scope.contains(document.activeElement))) { ev.preventDefault(); first.focus(); }
      return;
    }
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var k = ev.key;
    var onButton = document.activeElement && document.activeElement.tagName === "BUTTON";
    if (k === " " || k === "Spacebar" || k === "Enter") {
      if (onButton && document.activeElement.closest(".sw-summary, .sw-top, .sw-actions, .sw-back")) return;
      if (S.index >= S.pieces.length) return;
      ev.preventDefault(); toggleFlip();
      return;
    }
    if (S.flipped) {
      if (k.indexOf("Arrow") === 0) return; /* let the back face scroll; deck swipes are paused */
      return;
    }
    if (k === "ArrowLeft") { ev.preventDefault(); commit("next", null); }
    else if (k === "ArrowRight") { ev.preventDefault(); commit("heart", null); }
    else if (k === "ArrowUp") { ev.preventDefault(); commit("site", null); }
    else if (k === "z" || k === "Z" || k === "Backspace") { ev.preventDefault(); undo(); }
  });

  window.addEventListener("blur", function () { if (S.open) healFlip(S.cards && S.cards[0]); });
  document.addEventListener("visibilitychange", function () { if (S.open && document.hidden) healFlip(S.cards && S.cards[0]); });

  /* ---- boot  ------------------------------------------------------------------------------- */
  function boot() {
    if (!document.querySelector("article.piece[data-code]")) return;
    ensureLauncher();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.ddSwipe = {
    open: open, close: close, commit: function (a) { commit(a, null); }, undo: undo,
    flip: flipToBack, flipBack: flipBack,
    expand: toggleFlip, closeExpanded: flipBack,
    state: function () {
      return { open: S.open, index: S.index, total: S.pieces.length, history: S.history.map(function (h) { return { code: h.code, action: h.action }; }), flipped: !!S.flipped, expanded: !!S.flipped };
    }
  };
})();
