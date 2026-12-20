/* Design Digest v37: swipe review deck for report pages (daily and weekly).
   Loaded by report.js. Owner-only, like the heart buttons: visitors never see the launcher.
   Swipe left = Next, right = Heart, up = For site (owner). Tap = expand. Undo restores the last card
   and its prior Heart / For site state. All state changes go through report.js (ddReport), so the
   report page underneath always shows the same Heart / For site state. */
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
    expand: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>'
  };
  var SLOP = 8;            /* movement before a press counts as a drag */
  var DIST = 92;           /* commit distance, px */
  var VEL = 0.55;          /* commit velocity, px/ms */
  var FLY_MS = 340;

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
        alt: img ? img.getAttribute("alt") || "" : "",
        ratio: img && img.getAttribute("width") && img.getAttribute("height") ? img.getAttribute("width") + " / " + img.getAttribute("height") : "",
        takeaway: take ? take.textContent.replace(/^\s*What you learn\s*/i, "").trim() : "",
        author: author
      };
    });
  }

  /* ---- state ------------------------------------------------------------------------------ */
  var S = {
    open: false, pieces: [], index: 0, history: [],
    passHeart: {}, passSite: {},
    root: null, stage: null, cards: [], expanded: null, launcher: null,
    busy: false, lastFocus: null, scrollY: 0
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
        '</div>' +
        '<p class="sw-hint"></p>' +
      '</div>' +
      '<div class="sw-live" aria-live="polite"></div>';
    document.body.appendChild(root);
    S.root = root;
    S.stage = root.querySelector(".sw-stage");
    root.querySelector(".sw-close").addEventListener("click", close);
    root.querySelector(".sw-scrim").addEventListener("click", close);
    root.querySelectorAll(".sw-act").forEach(function (b) {
      b.addEventListener("click", function () {
        var a = b.dataset.act;
        if (a === "undo") undo();
        else commit(a, null);
      });
    });
  }

  function cardFor(piece, depth) {
    var card = el("article", "sw-card");
    card.dataset.code = piece.code;
    card.dataset.depth = String(depth);
    var media = piece.src
      ? '<div class="sw-media"' + (piece.ratio ? ' style="aspect-ratio:' + piece.ratio + '"' : "") + '><img src="' + piece.src + '" alt="" decoding="async" draggable="false"></div>'
      : '<div class="sw-media sw-media-empty" aria-hidden="true"></div>';
    card.innerHTML =
      media +
      '<div class="sw-body">' +
        '<p class="sw-meta"><span class="sw-code">' + escapeHtml(piece.code) + "</span>" +
          (piece.section ? '<span class="sw-sec">' + escapeHtml(piece.section) + "</span>" : "") +
          (piece.author ? '<span class="sw-author">' + escapeHtml(piece.author) + "</span>" : "") +
        "</p>" +
        '<h3 class="sw-title">' + escapeHtml(piece.title) + "</h3>" +
        (piece.takeaway ? '<p class="sw-take"><span class="sw-take-label">What you learn</span> ' + escapeHtml(piece.takeaway) + "</p>" : "") +
        '<p class="sw-state"></p>' +
      "</div>" +
      '<div class="sw-stamps" aria-hidden="true">' +
        '<span class="sw-stamp sw-stamp-next">Next</span>' +
        '<span class="sw-stamp sw-stamp-heart">' + ICON.heart + 'Heart</span>' +
        '<span class="sw-stamp sw-stamp-site">' + ICON.site + 'For site</span>' +
      "</div>" +
      '<span class="sw-tint" aria-hidden="true"></span>' +
      '<span class="sw-expand-hint" aria-hidden="true">' + ICON.expand + "</span>";
    paintState(card, piece.code);
    return card;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function paintState(card, code) {
    var r = report();
    var st = card.querySelector(".sw-state");
    if (!st || !r) return;
    var liked = r.isLiked(code), ad = r.isAdopted(code);
    card.classList.toggle("is-liked", liked);
    card.classList.toggle("is-adopted", ad);
    st.textContent = ad ? "Already marked for site" : liked ? "Already hearted" : "";
    st.hidden = !st.textContent;
  }

  function depthStyle(card, depth, t) {
    /* depth 0 = top; t (0..1) = progress of the top card toward leaving, which pulls the cards behind forward */
    var d = Math.max(0, depth - t);
    var scale = 1 - 0.05 * d;
    var y = 14 * d;
    var op = d <= 2 ? 1 - 0.22 * d : 0;
    card.style.transform = "translate3d(0," + y.toFixed(2) + "px,0) scale(" + scale.toFixed(4) + ")";
    card.style.opacity = op.toFixed(3);
    card.style.zIndex = String(10 - depth);
  }

  function renderStack(enterFrom) {
    var stage = S.stage;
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
      if (depth === 0) { card.tabIndex = 0; bindDrag(card); }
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
    var hearted = Object.keys(S.passHeart).length;
    var site = Object.keys(S.passSite).length;
    var box = el("div", "sw-card sw-summary");
    box.innerHTML =
      '<p class="sw-summary-kicker">Review complete</p>' +
      '<h3 class="sw-summary-title">' + reviewed + " of " + S.pieces.length + " reviewed</h3>" +
      '<dl class="sw-tally">' +
        '<div><dt>Hearted</dt><dd>' + hearted + "</dd></div>" +
        (isOwner() ? '<div><dt>For site</dt><dd>' + site + "</dd></div>" : "") +
        '<div><dt>Skipped</dt><dd>' + Math.max(0, reviewed - hearted) + "</dd></div>" +
      "</dl>" +
      '<div class="sw-summary-actions">' +
        '<button type="button" class="sw-pill" data-sum="undo">Undo last</button>' +
        '<button type="button" class="sw-pill" data-sum="again">Review again</button>' +
        '<button type="button" class="sw-pill sw-pill-strong" data-sum="back">Back to report</button>' +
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
    var hint = S.root.querySelector(".sw-hint");
    var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    hint.textContent = fine
      ? (isOwner() ? "← Next · → Heart · ↑ For site · Z Undo · Space Expand" : "← Next · → Heart · Z Undo · Space Expand")
      : (isOwner() ? "Swipe left to skip · right to heart · up for site · tap to expand" : "Swipe left to skip · right to heart · tap to expand");
  }

  function focusTop() {
    var t = S.cards[0];
    if (t) { try { t.focus({ preventScroll: true }); } catch (e) {} }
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
    closeExpanded();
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
    if (action === "next") return { x: -Math.max(w, 480) * 1.1, y: (release ? release.dy : 0) + vy * 120, r: -22 };
    if (action === "heart") return { x: Math.max(w, 480) * 1.1, y: (release ? release.dy : 0) + vy * 120, r: 22 };
    return { x: (release ? release.dx : 0) + vx * 120, y: -Math.max(h, 700) * 1.05, r: release ? clamp(release.dx * 0.04, -10, 10) : 0 };
  }

  function commit(action, release) {
    if (!S.open || S.busy || S.expanded) return;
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
    var finish = function () {
      S.busy = false;
      if (top && top.parentNode) top.remove();
      renderStack();
      if (S.index < S.pieces.length) focusTop();
    };
    if (!top || reduce.matches) { finish(); return; }
    /* promote the cards behind while the top card flies off */
    for (var d = 1; d < S.cards.length; d++) {
      if (!S.cards[d]) continue;
      S.cards[d].classList.add("is-settling");
      depthStyle(S.cards[d], d - 1, 0);
    }
    top.classList.add("is-flying");
    top.style.transition = "transform " + FLY_MS + "ms cubic-bezier(0.2, 0.7, 0.3, 1), opacity " + FLY_MS + "ms ease-in";
    top.style.transform = "translate3d(" + v.x.toFixed(1) + "px," + v.y.toFixed(1) + "px,0) rotate(" + v.r.toFixed(2) + "deg)";
    top.style.opacity = "0";
    setTimeout(finish, FLY_MS - 40);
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
    if (!S.open || S.busy || S.expanded || !S.history.length) return;
    var entry = S.history.pop();
    var r = report();
    delete S.passHeart[entry.code];
    delete S.passSite[entry.code];
    /* earlier swipes in this pass may also have hearted / marked it */
    S.history.forEach(function (h) {
      if (h.code !== entry.code) return;
      if (h.action === "heart" || h.action === "site") S.passHeart[entry.code] = true;
      if (h.action === "site") S.passSite[entry.code] = true;
    });
    /* wait for this swipe's own save to settle first, then revert only what it changed */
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

  /* ---- drag ------------------------------------------------------------------------------- */
  function decide(dx, dy, vx, vy) {
    var owner = isOwner();
    var up = -dy, upV = -vy;
    var horiz = Math.max(Math.abs(dx), Math.abs(vx) * 160);
    if (owner && up > 0 && up > Math.abs(dx) * 1.1 && (up > DIST || (upV > VEL && up > 28))) return "site";
    if (Math.abs(dx) >= Math.abs(dy) * 0.9 || !owner) {
      if (dx > DIST || (vx > VEL && dx > 28)) return "heart";
      if (dx < -DIST || (vx < -VEL && dx < -28)) return "next";
    }
    if (owner && up > DIST * 0.9 && up >= horiz) return "site";
    return null;
  }

  function paintDrag(card, dx, dy) {
    var rot = clamp(dx * 0.055, -16, 16);
    card.style.transform = "translate3d(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px,0) rotate(" + rot.toFixed(2) + "deg)";
    var owner = isOwner();
    var pSite = owner && dy < 0 ? clamp(-dy / DIST, 0, 1.25) : 0;
    var pHeart = dx > 0 ? clamp(dx / DIST, 0, 1.25) : 0;
    var pNext = dx < 0 ? clamp(-dx / DIST, 0, 1.25) : 0;
    if (pSite > Math.max(pHeart, pNext) * 1.1) { pHeart = 0; pNext = 0; } else { pSite = 0; }
    card.style.setProperty("--p-heart", pHeart.toFixed(3));
    card.style.setProperty("--p-next", pNext.toFixed(3));
    card.style.setProperty("--p-site", pSite.toFixed(3));
    var t = clamp(Math.max(pHeart, pNext, pSite), 0, 1);
    for (var d = 1; d < S.cards.length; d++) if (S.cards[d]) depthStyle(S.cards[d], d, t);
  }

  function clearDragPaint(card) {
    card.style.setProperty("--p-heart", "0");
    card.style.setProperty("--p-next", "0");
    card.style.setProperty("--p-site", "0");
  }

  function bindDrag(card) {
    var pid = null, sx = 0, sy = 0, dx = 0, dy = 0, dragging = false, samples = [], startT = 0;
    card.addEventListener("pointerdown", function (ev) {
      if (S.busy || pid !== null || (ev.pointerType === "mouse" && ev.button !== 0)) return;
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
        if (!cancelled && performance.now() - startT < 600) openExpanded(current());
        return;
      }
      var a = samples[0], b = samples[samples.length - 1];
      var dt = Math.max(1, b.t - a.t);
      var vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
      var action = cancelled ? null : decide(dx, dy, vx, vy);
      if (action) {
        clearDragPaint(card);
        commit(action, { dx: dx, dy: dy, vx: vx, vy: vy });
        return;
      }
      /* below threshold: damped spring back */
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
    card.addEventListener("pointercancel", function (ev) { release(ev, true); });
    card.addEventListener("lostpointercapture", function (ev) { if (pid !== null) release(ev, true); });
    card.addEventListener("dragstart", function (ev) { ev.preventDefault(); });
  }

  /* ---- expanded view ---------------------------------------------------------------------- */
  function openExpanded(piece) {
    if (!piece || S.expanded || !S.open) return;
    var sheet = el("div", "sw-expand");
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", piece.title);
    var panel = el("div", "sw-expand-panel");
    var bar = el("div", "sw-expand-bar");
    bar.innerHTML = '<span class="sw-code">' + escapeHtml(piece.code) + "</span>";
    var back = el("button", "sw-pill sw-expand-close", ICON.close + "<span>Back to deck</span>");
    back.type = "button";
    back.addEventListener("click", closeExpanded);
    bar.appendChild(back);
    var content = el("div", "sw-expand-content");
    var clone = piece.article.cloneNode(true);
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
    clone.querySelectorAll("button.heart, .save-msg").forEach(function (n) { n.remove(); });
    clone.querySelectorAll("img").forEach(function (img) {
      var src = img.getAttribute("data-src");
      if (src && img.getAttribute("src") !== src) img.setAttribute("src", src);
      img.loading = "eager";
    });
    content.appendChild(clone);
    panel.appendChild(bar);
    panel.appendChild(content);
    sheet.appendChild(panel);
    sheet.addEventListener("click", function (ev) { if (ev.target === sheet) closeExpanded(); });
    S.root.appendChild(sheet);
    S.expanded = sheet;
    if (!reduce.matches) { void sheet.offsetWidth; sheet.classList.add("is-in"); }
    back.focus({ preventScroll: true });
  }
  function closeExpanded() {
    if (!S.expanded) return;
    var s = S.expanded;
    S.expanded = null;
    s.remove();
    focusTop();
  }

  /* ---- keyboard --------------------------------------------------------------------------- */
  document.addEventListener("keydown", function (ev) {
    if (!S.open) return;
    if (ev.key === "Escape") { ev.preventDefault(); if (S.expanded) closeExpanded(); else close(); return; }
    if (ev.key === "Tab") {
      /* keep focus inside the deck */
      var scope = S.expanded || S.root;
      var f = Array.prototype.filter.call(scope.querySelectorAll('button:not([disabled]), a[href], [tabindex="0"]'), function (n) { return n.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && (document.activeElement === first || !scope.contains(document.activeElement))) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && (document.activeElement === last || !scope.contains(document.activeElement))) { ev.preventDefault(); first.focus(); }
      return;
    }
    if (S.expanded) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var k = ev.key;
    if (k === "ArrowLeft") { ev.preventDefault(); commit("next", null); }
    else if (k === "ArrowRight") { ev.preventDefault(); commit("heart", null); }
    else if (k === "ArrowUp") { ev.preventDefault(); commit("site", null); }
    else if (k === "z" || k === "Z" || k === "Backspace") { ev.preventDefault(); undo(); }
    else if (k === " " || k === "Spacebar" || k === "Enter") {
      if (document.activeElement && document.activeElement.tagName === "BUTTON" && (k === "Enter" || k === " ")) return;
      ev.preventDefault(); commit_expand();
    }
  });
  function commit_expand() { if (current()) openExpanded(current()); }

  /* ---- boot ------------------------------------------------------------------------------- */
  function boot() {
    if (!document.querySelector("article.piece[data-code]")) return;
    ensureLauncher();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.ddSwipe = {
    open: open, close: close, commit: function (a) { commit(a, null); }, undo: undo,
    expand: commit_expand, closeExpanded: closeExpanded,
    state: function () { return { open: S.open, index: S.index, total: S.pieces.length, history: S.history.map(function (h) { return { code: h.code, action: h.action }; }), expanded: !!S.expanded }; }
  };
})();
