/* Design Digest full-site gesture review deck (/review).
   Owner-only: /api/review returns { owner: false } for visitors, who only see a sign-in gate.
   Modes:
     - By status: Outstanding (Recent 7d default + All time toggle + per-day counts), Skipped, Hearted, For site
     - By day: any daily, weekly, or ad-hoc edition, plus Library
   Gestures (front):
     - Swipe left: Next (marks Skipped only if currently None)
     - Swipe right: Heart & next
     - Swipe up: For site (also hearts) & next
     - Swipe down (tier 1): Previous card, status unchanged
     - Longer pull down (tier 2): Undo last status change
     - Tap: 3D flip to full back face with pinned status row (None / Skipped / Hearted / For site)
   Desktop keys:
     - ArrowLeft / ArrowRight / ArrowUp: swipe actions
     - ArrowDown: previous card (status unchanged)
     - Cmd/Ctrl+Z, Z, Backspace: undo last status change
     - 0 / 1 / 2 / 3: set status (None / Skipped / Hearted / For site) without advancing
     - Space / Enter: flip card
     - Esc: flip back, or return to reports */
(function () {
  "use strict";
  if (window.__ddReview) return;
  window.__ddReview = true;

  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var HEART_D = "M12 21s-6.7-4.35-9.33-8.22C1.04 10.4 1.2 7.1 3.4 5.4 5.3 3.9 8 4.15 9.7 6.1L12 8.6l2.3-2.5C16 4.15 18.7 3.9 20.6 5.4c2.2 1.7 2.36 5 0.73 7.38C18.7 16.65 12 21 12 21z";
  var ICON = {
    heart: '<svg class="sw-heart-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="' + HEART_D + '"/></svg>',
    site: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>',
    prev: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 5v14"/><path d="M6 13l6 6 6-6"/></svg>',
    undo: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M8.5 5.5 4.5 9.5l4 4"/><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3"/></svg>',
    flip: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.6"/><path d="M20 4v4.6h-4.6"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.4"/><path d="M4 20v-4.6h4.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>',
    ext: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false"><path d="M7.5 16.5l9-9"/><path d="M9 7.5h7.5V15"/></svg>',
    skip: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>',
    none: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="6.5"/></svg>',
    replay: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.6"/><path d="M20 4v4.6h-4.6"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.4"/><path d="M4 20v-4.6h4.6"/></svg>',
    reports: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M7 3.5h7.6L19 7.9V20.5H7z"/><path d="M14.4 3.5v4.6H19"/><path d="M10 12.5h6M10 16h6"/></svg>'
  };

  var SLOP = 8;
  var DIST = 120;          /* left / right commit distance */
  var DIST_UP = 115;       /* up commit distance */
  var DIST_PREV = 72;      /* down tier 1: previous card (no status change) */
  var DIST_UNDO = 165;     /* down tier 2: undo last status change */
  var VEL = 0.78;          /* flick velocity threshold, px/ms */
  var FLICK_MIN = 54;
  var FOLLOW = 0.85;
  var FLY_MS = 360;
  var FLIP_BACK_RATIO = 0.36; /* deliberate flip-back: 36% of the card width */
  var FLIP_BACK_FLICK_MIN = 70;
  var FLICK = 1.0;            /* flip-back flick must be clearly fast, px/ms */
  function flipBackThreshold(card) {
    return (card && card.offsetWidth ? card.offsetWidth : 370) * FLIP_BACK_RATIO;
  }
  var RECENT_DAYS = 7;

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var STATUS_LABEL = { none: "None", skipped: "Culled", hearted: "Circled", site: "On wall" };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function vibrate(p) { try { if (navigator && typeof navigator.vibrate === "function" && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch (e) {} }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function handleOf(author) {
    var a = String(author || "").trim();
    var m = a.match(/@[^\s(]+/);
    return m ? m[0] : a.replace(/\s*\([^)]*\)\s*$/, "");
  }
  function shortDate(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso || "";
    return parseInt(m[3], 10) + " " + MONTHS[parseInt(m[2], 10) - 1];
  }
  function editionLabel(slug, reportMap) {
    if (!slug || slug === "library") return "Archive";
    var r = reportMap && reportMap[slug];
    if (r) {
      var d = shortDate(r.date || slug);
      if (r.type === "weekly" || /-weekly$/i.test(slug)) return d + " · Weekly";
      if (r.type === "adhoc") return d + " · Special";
      return d;
    }
    var m = String(slug).match(/^(\d{4}-\d{2}-\d{2})(?:-(.+))?$/);
    if (!m) return slug;
    var base = shortDate(m[1]);
    if (!m[2]) return base;
    if (m[2] === "weekly") return base + " · Weekly";
    return base + " · " + m[2].replace(/-/g, " ");
  }
  function isoDayNumber(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return 0;
    return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
  }
  function slugOf(piece) {
    if (piece.edition_slug) return piece.edition_slug;
    if (piece.appearance && piece.appearance.kind === "library") return "library";
    if (piece.appearance && piece.appearance.href) {
      var m = piece.appearance.href.match(/\/reports\/([^/?#]+?)\.html/i);
      if (m) return m[1];
    }
    return piece.edition || "library";
  }

  /* ---- state ------------------------------------------------------------------------------ */
  var S = {
    active: false,
    booted: false,
    booting: false,
    owner: false,
    pieces: [],
    byCode: {},
    editions: [],       /* [{ slug, label, date, type, dayNum }] newest first, library last */
    reportMap: {},
    recentSlugs: new Set(),
    liked: new Set(),
    adopted: new Set(),
    skipped: new Set(),
    mode: "status",     /* "status" | "day" */
    statusFilter: "outstanding", /* "outstanding" | "skipped" | "hearted" | "site" */
    scope: "recent",    /* "recent" | "all" (for outstanding) */
    daySlug: "",
    queue: [],
    index: 0,
    undoStack: [],      /* [{ code, prev, next, label }] */
    sessionChanges: 0,
    cards: [],
    flipped: false,
    busy: false,
    exit: null,
    flipHeal: 0,
    chains: {},
    seqs: {},
    toastTimer: 0
  };

  function statusOf(code) {
    if (S.adopted.has(code)) return "site";
    if (S.liked.has(code)) return "hearted";
    if (S.skipped.has(code)) return "skipped";
    return "none";
  }

  function applyLocalStatus(code, status) {
    if (status === "site") { S.adopted.add(code); S.liked.add(code); S.skipped.delete(code); }
    else if (status === "hearted") { S.adopted.delete(code); S.liked.add(code); S.skipped.delete(code); }
    else if (status === "skipped") { S.adopted.delete(code); S.liked.delete(code); S.skipped.add(code); }
    else { S.adopted.delete(code); S.liked.delete(code); S.skipped.delete(code); }
    try {
      window.dispatchEvent(new CustomEvent("dd:review-sync", {
        detail: { liked: Array.from(S.liked), adopted: Array.from(S.adopted) }
      }));
    } catch (e) {}
  }

  function enqueue(code, job) {
    var prev = S.chains[code] || Promise.resolve();
    var next = prev.then(job, job);
    S.chains[code] = next.catch(function () {});
    return next;
  }

  function postJson(url, payload) {
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    });
  }

  function persistStatus(code, prev, next) {
    S.seqs[code] = (S.seqs[code] || 0) + 1;
    var seq = S.seqs[code];
    applyLocalStatus(code, next);
    paintCounts();
    paintCardStates(code);
    syncFromIndex();

    return enqueue(code, function () {
      var p = Promise.resolve();
      if (next === "site") {
        p = p.then(function () { return postJson("/api/adopt", { code: code, adopt: true }); });
      } else if (next === "hearted") {
        if (prev === "site") {
          p = p.then(function () { return postJson("/api/adopt", { code: code, adopt: false }); });
        } else {
          p = p.then(function () { return postJson("/api/like", { code: code, liked: true }); });
        }
      } else if (next === "skipped") {
        if (prev === "site") {
          p = p.then(function () { return postJson("/api/adopt", { code: code, adopt: false }); });
          p = p.then(function () { return postJson("/api/like", { code: code, liked: false }); });
        } else if (prev === "hearted") {
          p = p.then(function () { return postJson("/api/like", { code: code, liked: false }); });
        }
        p = p.then(function () { return postJson("/api/skip", { code: code, skipped: true }); });
      } else {
        /* none */
        if (prev === "site") {
          p = p.then(function () { return postJson("/api/adopt", { code: code, adopt: false }); });
          p = p.then(function () { return postJson("/api/like", { code: code, liked: false }); });
        } else if (prev === "hearted") {
          p = p.then(function () { return postJson("/api/like", { code: code, liked: false }); });
        } else if (prev === "skipped") {
          p = p.then(function () { return postJson("/api/skip", { code: code, skipped: false }); });
        }
      }
      return p.then(function () { return true; }).catch(function () {
        if (S.seqs[code] !== seq) return false;
        applyLocalStatus(code, prev);
        paintCounts();
        paintCardStates(code);
        syncFromIndex();
        showToast("Couldn't save " + code, { error: true, short: "Couldn't save", code: code });
        return false;
      });
    });
  }

  /* ---- toast ------------------------------------------------------------------------------ */
  function hideToast() {
    var box = $("rv-toast");
    if (!box) return;
    box.classList.remove("is-visible");
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () {
      box.hidden = true;
      var slot = $("rv-progress-bar");
      if (slot) slot.classList.remove("has-toast");
    }, 160);
  }

  function showToast(text, opts) {
    opts = opts || {};
    var box = $("rv-toast");
    var txt = $("rv-toast-text");
    var btn = $("rv-toast-undo");
    var timer = $("rv-toast-timer");
    var icon = box && box.querySelector(".rv-toast-dot");
    var sep = $("rv-toast-sep");
    var slot = $("rv-progress-bar");
    if (!box || !txt) return;
    clearTimeout(S.toastTimer);
    var visible = opts.short || text;
    txt.textContent = visible;
    box.setAttribute("aria-label", text + (opts.canUndo ? " · Undo" : ""));
    box.dataset.status = opts.status || "";
    if (icon) {
      var key = opts.undo ? "undo" : ({ hearted: "heart", site: "site", skipped: "skip", none: "none" })[opts.status];
      if (key && ICON[key]) {
        icon.innerHTML = ICON[key];
        icon.classList.add("has-icon");
      } else {
        icon.textContent = "";
        icon.classList.remove("has-icon");
      }
    }
    box.classList.toggle("is-error", !!opts.error);
    if (btn) {
      btn.hidden = !opts.canUndo;
      btn.setAttribute("aria-label", opts.code ? "Undo " + (STATUS_LABEL[opts.status] || "change") + " · " + opts.code : "Undo");
    }
    if (sep) sep.hidden = !opts.canUndo;
    var dur = opts.error ? 4400 : 3400;
    box.style.setProperty("--dd-toast-duration", dur + "ms");
    var wasVisible = !box.hidden && box.classList.contains("is-visible");
    if (slot) slot.classList.add("has-toast");
    box.hidden = false;
    if (!wasVisible) box.classList.remove("is-visible");
    if (timer) {
      timer.style.animation = "none";
      void timer.offsetWidth;
      timer.style.animation = "";
    }
    if (!wasVisible) {
      void box.offsetWidth;
      box.classList.add("is-visible");
    }
  }

  function bindToast() {
    var box = $("rv-toast");
    var timer = $("rv-toast-timer");
    var btn = $("rv-toast-undo");
    if (timer) timer.addEventListener("animationend", hideToast);
    if (btn) btn.addEventListener("click", function () { hideToast(); undoLast(); });
    if (box && reduce.matches) {
      /* In reduced-motion mode, CSS animations may not run: auto-hide via timeout */
    }
  }

  /* ---- queue & editions ------------------------------------------------------------------- */
  function buildEditions(pieces, reports) {
    var rmap = {};
    (reports || []).forEach(function (r) {
      if (!r || !r.file) return;
      var slug = r.file.replace(/\.html$/i, "");
      rmap[slug] = r;
    });
    S.reportMap = rmap;

    var orderMap = {};
    var list = [];
    var idx = 0;
    (reports || []).forEach(function (r) {
      if (!r || !r.file) return;
      var slug = r.file.replace(/\.html$/i, "");
      if (orderMap[slug] != null) return;
      orderMap[slug] = idx++;
      list.push({
        slug: slug,
        label: editionLabel(slug, rmap),
        date: r.date || slug.slice(0, 10),
        type: r.type || (/-weekly$/i.test(slug) ? "weekly" : "daily"),
        dayNum: isoDayNumber(r.date || slug)
      });
    });

    var hasLibrary = false;
    pieces.forEach(function (p) {
      var slug = slugOf(p);
      if (slug === "library") { hasLibrary = true; return; }
      if (orderMap[slug] == null) {
        orderMap[slug] = idx++;
        list.push({
          slug: slug,
          label: editionLabel(slug, rmap),
          date: p.edition || slug.slice(0, 10),
          type: /-weekly$/i.test(slug) ? "weekly" : "daily",
          dayNum: isoDayNumber(p.edition || slug)
        });
      }
    });

    list.sort(function (a, b) {
      if (b.dayNum !== a.dayNum) return b.dayNum - a.dayNum;
      return (orderMap[a.slug] || 0) - (orderMap[b.slug] || 0);
    });
    if (hasLibrary) {
      list.push({ slug: "library", label: "Library", date: "", type: "library", dayNum: 0 });
    }
    S.editions = list;

    /* Compute recent window: last RECENT_DAYS calendar days from newest edition */
    var maxDay = list.length ? list[0].dayNum : 0;
    var recent = new Set();
    list.forEach(function (ed) {
      if (ed.slug !== "library" && maxDay && ed.dayNum >= maxDay - RECENT_DAYS) recent.add(ed.slug);
    });
    S.recentSlugs = recent;

    /* Sort pieces newest edition first, then sort_order asc */
    var edRank = {};
    list.forEach(function (ed, i) { edRank[ed.slug] = i; });
    pieces.sort(function (a, b) {
      var ra = edRank[slugOf(a)]; if (ra == null) ra = 9999;
      var rb = edRank[slugOf(b)]; if (rb == null) rb = 9999;
      if (ra !== rb) return ra - rb;
      return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
    });
  }

  function outstandingInRecent() {
    var recentItems = S.pieces.filter(function (p) {
      return statusOf(p.code) === "none" && S.recentSlugs.has(slugOf(p));
    });
    if (recentItems.length) return recentItems;
    /* Fallback: if recent 7d is empty, surface the 3 most recent editions that still have outstanding items */
    var fallbackSlugs = new Set();
    for (var i = 0; i < S.pieces.length && fallbackSlugs.size < 3; i++) {
      if (statusOf(S.pieces[i].code) === "none") fallbackSlugs.add(slugOf(S.pieces[i]));
    }
    if (!fallbackSlugs.size) return [];
    return S.pieces.filter(function (p) { return statusOf(p.code) === "none" && fallbackSlugs.has(slugOf(p)); });
  }

  function computeQueue() {
    if (S.mode === "day") {
      return S.pieces.filter(function (p) { return slugOf(p) === S.daySlug; });
    }
    if (S.statusFilter === "outstanding") {
      if (S.scope === "recent") return outstandingInRecent();
      return S.pieces.filter(function (p) { return statusOf(p.code) === "none"; });
    }
    if (S.statusFilter === "skipped") {
      return S.pieces.filter(function (p) { return statusOf(p.code) === "skipped"; });
    }
    if (S.statusFilter === "hearted") {
      return S.pieces.filter(function (p) { return S.liked.has(p.code); });
    }
    if (S.statusFilter === "site") {
      return S.pieces.filter(function (p) { return S.adopted.has(p.code); });
    }
    return S.pieces.slice();
  }

  function paintCounts() {
    var allOut = 0, recentOut = 0, skipN = 0, heartN = 0, siteN = 0;
    var recentSet = S.recentSlugs;
    S.pieces.forEach(function (p) {
      var st = statusOf(p.code);
      if (st === "none") {
        allOut++;
        if (recentSet.has(slugOf(p))) recentOut++;
      } else if (st === "skipped") skipN++;
      if (S.liked.has(p.code)) heartN++;
      if (S.adopted.has(p.code)) siteN++;
    });
    var setC = function (k, v) {
      var n = document.querySelector('[data-count="' + k + '"]');
      if (n) n.textContent = String(v);
    };
    setC("outstanding", S.scope === "recent" ? (recentOut || outstandingInRecent().length) : allOut);
    setC("skipped", skipN);
    setC("hearted", heartN);
    setC("site", siteN);

    var recBtn = document.querySelector('.rv-scope-btn[data-scope="recent"]');
    var allBtn = document.querySelector('.rv-scope-btn[data-scope="all"]');
    if (recBtn) recBtn.textContent = "Recent (" + recentOut + ")";
    if (allBtn) allBtn.textContent = "All time (" + allOut + ")";

    /* Refresh day select counts */
    var sel = $("rv-day-select");
    if (sel && S.editions.length) {
      var counts = {};
      var done = {};
      S.pieces.forEach(function (p) {
        var s = slugOf(p);
        counts[s] = (counts[s] || 0) + 1;
        if (statusOf(p.code) !== "none") done[s] = (done[s] || 0) + 1;
      });
      if (sel.options.length !== S.editions.length) {
        sel.innerHTML = "";
        S.editions.forEach(function (ed) {
          var opt = document.createElement("option");
          opt.value = ed.slug;
          sel.appendChild(opt);
        });
      }
      S.editions.forEach(function (ed, i) {
        var tot = counts[ed.slug] || 0;
        var d = done[ed.slug] || 0;
        var opt = sel.options[i];
        if (opt) opt.textContent = ed.label + "  (" + d + "/" + tot + ")";
      });
      if (S.daySlug) sel.value = S.daySlug;
    }

    paintOutstandingDayChips();
  }

  function paintOutstandingDayChips() {
    var wrap = $("rv-day-chips");
    if (!wrap) return;
    var show = S.mode === "status" && S.statusFilter === "outstanding";
    wrap.hidden = !show;
    if (!show) return;

    var byDay = {};
    var order = [];
    S.pieces.forEach(function (p) {
      if (statusOf(p.code) !== "none") return;
      var s = slugOf(p);
      if (S.scope === "recent" && !S.recentSlugs.has(s)) return;
      if (!byDay[s]) { byDay[s] = 0; order.push(s); }
      byDay[s]++;
    });
    if (!order.length) { wrap.hidden = true; return; }
    wrap.innerHTML = order.slice(0, 10).map(function (slug) {
      return '<button type="button" class="rv-day-chip" data-jump-day="' + escapeHtml(slug) + '">' +
        '<span>' + escapeHtml(editionLabel(slug, S.reportMap)) + '</span>' +
        '<span class="rv-day-chip-n">' + byDay[slug] + '</span>' +
      '</button>';
    }).join("");
    wrap.querySelectorAll("[data-jump-day]").forEach(function (b) {
      b.addEventListener("click", function () {
        var slug = b.getAttribute("data-jump-day");
        /* Jump to the first card of this day in the current queue, or switch to By day */
        var idx = S.queue.findIndex(function (p) { return slugOf(p) === slug; });
        if (idx !== -1) jumpTo(idx);
        else { S.mode = "day"; S.daySlug = slug; rebuildQueue(true); }
      });
    });
    highlightActiveDayChip();
  }

  function highlightActiveDayChip() {
    var wrap = $("rv-day-chips");
    if (!wrap || wrap.hidden) return;
    var piece = S.queue[S.index];
    var activeSlug = piece ? slugOf(piece) : "";
    wrap.querySelectorAll("[data-jump-day]").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-jump-day") === activeSlug);
    });
  }

  function syncUrl() {
    if (!S.active) return;
    var params = new URLSearchParams();
    if (S.mode === "day" && S.daySlug) {
      params.set("day", S.daySlug);
    } else {
      params.set("status", S.statusFilter);
      if (S.statusFilter === "outstanding" && S.scope === "all") params.set("scope", "all");
    }
    var qs = params.toString();
    if (window.__ddReviewHost && window.__ddReviewHost.setHashQs) {
      window.__ddReviewHost.setHashQs(qs);
    } else if (history.replaceState) {
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
    }
  }

  function syncControlUI() {
    document.querySelectorAll(".rv-seg-btn").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.mode === S.mode ? "true" : "false");
    });
    var pills = $("rv-status-pills");
    var scope = $("rv-scope");
    var dayWrap = $("rv-day-wrap");
    if (pills) pills.hidden = S.mode !== "status";
    if (scope) scope.hidden = !(S.mode === "status" && S.statusFilter === "outstanding");
    if (dayWrap) dayWrap.hidden = S.mode !== "day";

    document.querySelectorAll(".rv-pill").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.status === S.statusFilter ? "true" : "false");
    });
    document.querySelectorAll(".rv-scope-btn").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.scope === S.scope ? "true" : "false");
    });
    paintCounts();
    paintFiltersLabel();
  }

  function rebuildQueue(resetIndex) {
    if (S.exit && !S.exit.done) S.exit.finish();
    S.queue = computeQueue();
    if (resetIndex) S.index = 0;
    else S.index = clamp(S.index, 0, S.queue.length);
    syncControlUI();
    syncUrl();
    renderHistoryStrip();
    renderStack();
    focusTop();
    /* Phone immersive: after picking a filter, collapse the sheet so the deck fills the screen again. */
    if (document.body.classList.contains("rv-immersive") && document.body.classList.contains("rv-filters-open")) {
      setFiltersOpen(false);
    }
  }

  /* ---- index-driven UI (D1221-I1) --------------------------------------------------------- */
  function renderHistoryStrip() {
    var box = $("rv-history");
    if (!box) return;
    var total = S.queue.length;
    box.innerHTML = "";
    if (!total) return;
    /* Cap visible interactive segments for huge queues while keeping a scrubbable window */
    var maxDots = window.innerWidth <= 640 ? 20 : 36;
    if (total <= maxDots) {
      S.queue.forEach(function (p, i) {
        var dot = el("button", "rv-dot");
        dot.type = "button";
        dot.dataset.idx = String(i);
        dot.dataset.code = p.code;
        dot.dataset.st = statusOf(p.code);
        dot.setAttribute("aria-label", "Card " + (i + 1) + ": " + p.title);
        dot.addEventListener("click", function () { jumpTo(i); });
        box.appendChild(dot);
      });
    } else {
      var track = el("div", "rv-track");
      var fill = el("span", "rv-track-fill");
      track.appendChild(fill);
      track.addEventListener("click", function (ev) {
        var rect = track.getBoundingClientRect();
        var ratio = clamp((ev.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
        jumpTo(Math.min(total - 1, Math.floor(ratio * total)));
      });
      box.appendChild(track);
    }
    syncFromIndex();
  }

  function syncFromIndex() {
    var total = S.queue.length;
    var done = S.index >= total;
    var shown = total ? Math.min(S.index + 1, total) : 0;
    var prog = $("rv-progress");
    if (prog) prog.textContent = total ? shown + " / " + total : "0 / 0";

    var edPill = $("rv-edition-pill");
    var piece = S.queue[S.index];
    if (edPill) {
      if (piece) {
        edPill.textContent = editionLabel(slugOf(piece), S.reportMap);
        edPill.hidden = false;
      } else {
        edPill.hidden = true;
      }
    }

    var box = $("rv-history");
    if (box) {
      var dots = box.querySelectorAll(".rv-dot");
      if (dots.length) {
        dots.forEach(function (d, i) {
          var p = S.queue[i];
          if (p) d.dataset.st = statusOf(p.code);
          d.classList.toggle("is-current", i === S.index);
          d.classList.toggle("is-past", i < S.index);
        });
      } else {
        var fill = box.querySelector(".rv-track-fill");
        if (fill) fill.style.transform = "scaleX(" + (total ? Math.min(total, S.index + 1) / total : 0).toFixed(4) + ")";
      }
    }

    /* Highlight active edition in day-chips & select directly from index */
    highlightActiveDayChip();

    var app = $("rv-app");
    if (app) {
      app.classList.toggle("is-done", done);
      app.querySelectorAll(".sw-act").forEach(function (b) {
        var a = b.dataset.act;
        if (a === "prev") b.disabled = S.index <= 0;
        else if (a === "undo") b.disabled = !S.undoStack.length;
        else b.disabled = done;
      });
    }

    var hint = $("rv-keys-hint");
    if (hint) {
      var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
      hint.textContent = "";
      hint.hidden = true;
    }
  }

  /* ---- cards ------------------------------------------------------------------------------ */
  function backBodyHtml(piece) {
    var parts = [];
    if (piece.thumb) {
      var alt = (piece.media && piece.media.alt) || piece.title || "";
      var iw = piece.media && Number(piece.media.width);
      var ih = piece.media && Number(piece.media.height);
      var dims = iw > 0 && ih > 0 && isFinite(iw) && isFinite(ih)
        ? ' width="' + iw + '" height="' + ih + '"' : "";
      parts.push('<figure class="rv-back-fig"><img src="' + escapeHtml(piece.thumb) + '" alt="' + escapeHtml(alt) + '"' + dims + ' loading="eager" decoding="async"></figure>');
    }
    parts.push('<h3 class="rv-back-title">' + escapeHtml(piece.title) + '</h3>');

    var meta = [];
    if (piece.props && piece.props.author) meta.push(escapeHtml(piece.props.author));
    else if (piece.creator) meta.push("@" + escapeHtml(piece.creator));
    if (piece.props && piece.props.date) meta.push(escapeHtml(piece.props.date));
    if (piece.props && piece.props.engagement) meta.push(escapeHtml(piece.props.engagement));
    if (meta.length) parts.push('<p class="rv-back-meta">' + meta.join(" · ") + '</p>');

    if (piece.takeaway) {
      parts.push('<div class="takeaway"><strong>What you learn</strong> ' + escapeHtml(piece.takeaway) + '</div>');
    }
    (piece.summary || []).forEach(function (para) {
      parts.push('<p class="rv-back-p">' + escapeHtml(para) + '</p>');
    });

    var links = [];
    if (piece.url) links.push({ href: piece.url, label: "Open on X" });
    (piece.links || []).forEach(function (l) {
      if (l && l.url && l.url !== piece.url) links.push({ href: l.url, label: l.label || l.title || l.url });
    });
    if (piece.repo) links.push({ href: piece.repo, label: "GitHub repo" });
    if (piece.guide) links.push({ href: piece.guide, label: "Development recipe" });
    if (piece.appearance && piece.appearance.href) {
      links.push({ href: piece.appearance.href, label: "Open contact sheet" });
    }
    if (links.length) {
      parts.push('<div class="rv-back-links">' + links.map(function (l) {
        var ext = /^https?:/i.test(l.href);
        return '<a class="pill-link rv-back-link" href="' + escapeHtml(l.href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' +
          '<span>' + escapeHtml(l.label) + '</span>' + (ext ? ICON.ext : '') + '</a>';
      }).join("") + '</div>');
    }
    return parts.join("");
  }

  function cardFor(piece, depth) {
    var card = el("article", "sw-card rv-card");
    card.dataset.code = piece.code;
    card.dataset.depth = String(depth);

    var ratio = piece.media && piece.media.width && piece.media.height
      ? Number(piece.media.width) / Number(piece.media.height) : 0;
    var media = piece.thumb
      ? '<div class="sw-media' + (ratio && ratio < 1.15 ? " is-tall" : "") + '"><img src="' + escapeHtml(piece.thumb) + '" alt="" decoding="async" draggable="false"></div>'
      : '<div class="sw-media sw-media-empty" aria-hidden="true"></div>';

    var author = handleOf((piece.props && piece.props.author) || (piece.creator ? "@" + piece.creator : ""));
    var excerpt = piece.takeaway || (piece.summary && piece.summary[0]) || "";
    var edLab = editionLabel(slugOf(piece), S.reportMap);

    var front =
      '<div class="sw-face sw-front">' +
        media +
        '<div class="sw-body">' +
          '<p class="sw-meta">' +
            '<span class="sw-frame-code">' + escapeHtml(piece.code) + '</span>' +
            '<span class="sw-sec">' + escapeHtml(edLab) + '</span>' +
            (piece.section ? '<span class="sw-sec rv-sec-sub">' + escapeHtml(piece.section) + '</span>' : '') +
            (author ? '<span class="sw-author">' + escapeHtml(author) + '</span>' : '') +
          '</p>' +
          '<h3 class="sw-title">' + escapeHtml(piece.title) + '</h3>' +
          (excerpt ? '<p class="sw-excerpt">' + escapeHtml(excerpt) + '</p>' : '') +
        '</div>' +
        '<div class="sw-foot">' +
          '<span class="sw-state" hidden></span>' +
          '<span class="sw-flip-hint" aria-hidden="true">' + ICON.flip + '</span>' +
        '</div>' +
        '<div class="sw-stamps" aria-hidden="true">' +
          '<span class="sw-stamp sw-stamp-next">Cull</span>' +
          '<span class="sw-stamp sw-stamp-heart sw-grease-mark"><svg class="sw-grease-ring" viewBox="0 0 118 46" aria-hidden="true"><path pathLength="100" d="M22,9 C51,1 99,3 111,16 C119,26 103,40 68,42 C34,43 8,36 6,24 C4,12 19,5 46,6" /></svg><span>Circled</span></span>' +
          '<span class="sw-stamp sw-stamp-site">' + ICON.site + 'Print to wall</span>' +
          '<span class="sw-stamp rv-stamp-prev">' + ICON.prev + 'Previous</span>' +
          '<span class="sw-stamp rv-stamp-undo">' + ICON.undo + 'Undo</span>' +
        '</div>' +
      '</div>';

    var back =
      '<div class="sw-face sw-back" aria-hidden="true">' +
        '<div class="rv-status-row" role="group" aria-label="Piece status">' +
          '<div class="rv-status-seg" data-liquid-group="aria-pressed">' +
            '<button type="button" class="rv-st-btn" data-set-st="none" data-key="0" aria-label="None" title="None">' + ICON.none + '</button>' +
            '<button type="button" class="rv-st-btn" data-set-st="skipped" data-key="1" aria-label="Skip" title="Skip">' + ICON.skip + '</button>' +
            '<button type="button" class="rv-st-btn" data-set-st="hearted" data-key="2" aria-label="Heart" title="Heart">' + ICON.heart + '</button>' +
            '<button type="button" class="rv-st-btn" data-set-st="site" data-key="3" aria-label="For site" title="For site">' + ICON.site + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="sw-back-scroll">' + backBodyHtml(piece) + '</div>' +
      '</div>';

    card.innerHTML = '<div class="sw-flip-stage"><div class="sw-flip">' + front + back + '</div></div>';
    paintCardState(card, piece.code);
    return card;
  }

  function paintCardState(card, code) {
    var st = statusOf(code);
    card.dataset.status = st;
    card.classList.toggle("is-liked", st === "hearted" || st === "site");
    card.classList.toggle("is-adopted", st === "site");
    card.classList.toggle("is-skipped", st === "skipped");

    var badge = card.querySelector(".sw-state");
    if (badge) {
      badge.textContent = st === "none" ? "" : STATUS_LABEL[st];
      badge.hidden = st === "none";
    }
    var nextStamp = card.querySelector(".sw-stamp-next");
    if (nextStamp) {
      nextStamp.textContent = st === "none" ? "Cull" : "Next";
    }
    card.querySelectorAll(".rv-st-btn").forEach(function (b) {
      var active = b.dataset.setSt === st;
      b.setAttribute("aria-pressed", active ? "true" : "false");
      b.classList.toggle("is-active", active);
    });
  }

  function paintCardStates(code) {
    S.cards.forEach(function (c) { if (c && c.dataset.code === code) paintCardState(c, code); });
  }

  function depthStyle(card, depth, t) {
    var d = Math.max(0, depth - t);
    var scale = 1 - 0.045 * d;
    var y = 13 * d;
    var op = d <= 2.2 ? 1 : 0;
    card.style.transform = "translate3d(0," + y.toFixed(2) + "px,0) scale(" + scale.toFixed(4) + ")";
    card.style.opacity = op.toFixed(3);
    card.style.zIndex = String(10 - depth);
    card.style.setProperty("--depth", d.toFixed(3));
  }


  /* === Darkroom v73: 35mm Film Gate, Mechanical Drum Counter, Exposure Flash & Optical Loupe === */
  var LT = { railX: 0, lastIndex: -1, loupeMode: false, loupeOpen: false, loupeEl: null, flashEl: null, gateTop: null, gateBot: null, gateCode: null, counterVal: null, counterTot: null, loupeBtn: null, imgRect: null, imgSrc: "" };

  function ensureFilmGate() {
    var stage = $("rv-stage");
    if (!stage || !stage.parentNode) return;
    if (!LT.gateTop) {
      var bar = document.createElement("div");
      bar.className = "lt-gate-bar";
      bar.innerHTML =
        '<span><span class="film-stock">DD 400</span> · <span id="lt-gate-code">—</span></span>' +
        '<span class="lt-counter-wrap"><span class="lt-counter-drum"><span class="lt-counter-val" id="lt-counter-val">01</span></span><span id="lt-counter-tot">/ 00</span></span>' +
        '<button type="button" class="lt-loupe-btn" id="lt-loupe-btn" aria-pressed="false">Loupe</button>';
      var topRail = document.createElement("div");
      topRail.className = "film-rail lt-gate-rail";
      topRail.setAttribute("aria-hidden", "true");
      topRail.innerHTML = '<div class="film-rail-track"></div>';
      var botRail = document.createElement("div");
      botRail.className = "film-rail lt-gate-rail";
      botRail.setAttribute("aria-hidden", "true");
      botRail.innerHTML = '<div class="film-rail-track"></div>';
      stage.parentNode.insertBefore(bar, stage);
      stage.parentNode.insertBefore(topRail, stage);
      stage.parentNode.insertBefore(botRail, stage.nextSibling);
      LT.gateTop = topRail;
      LT.gateBot = botRail;
      LT.gateCode = $("lt-gate-code");
      LT.counterVal = $("lt-counter-val");
      LT.counterTot = $("lt-counter-tot");
      LT.loupeBtn = $("lt-loupe-btn");
      if (LT.loupeBtn) {
        LT.loupeBtn.addEventListener("click", function () {
          LT.loupeMode = !LT.loupeMode;
          LT.loupeBtn.setAttribute("aria-pressed", LT.loupeMode ? "true" : "false");
          if (!LT.loupeMode) closeLoupe();
        });
      }
    }
    if (!LT.flashEl) {
      var fl = document.createElement("div");
      fl.className = "lt-expose-flash";
      fl.setAttribute("aria-hidden", "true");
      document.body.appendChild(fl);
      LT.flashEl = fl;
    }
    if (!LT.loupeEl) {
      var lp = document.createElement("div");
      lp.className = "lt-loupe";
      lp.setAttribute("aria-hidden", "true");
      document.body.appendChild(lp);
      LT.loupeEl = lp;
    }
  }

  function setRailShift(px, instant) {
    if (!LT.gateTop || !LT.gateBot) return;
    [LT.gateTop, LT.gateBot].forEach(function (r) {
      var tr = r.querySelector(".film-rail-track");
      if (!tr) return;
      tr.style.transition = instant ? "none" : "";
      tr.style.setProperty("--rail-x", px.toFixed(1) + "px");
    });
  }

  function syncFilmGate(dir) {
    ensureFilmGate();
    var total = S.queue.length;
    var idx = Math.min(S.index + 1, Math.max(1, total));
    var piece = S.queue[S.index];
    if (LT.gateCode) LT.gateCode.textContent = piece ? (piece.code + " ▸") : "END";
    if (LT.counterTot) LT.counterTot.textContent = "/ " + String(total).padStart(2, "0");
    if (LT.counterVal) {
      var txt = String(total ? idx : 0).padStart(2, "0");
      if (LT.counterVal.textContent !== txt) {
        LT.counterVal.textContent = txt;
        if (dir && !reduce.matches) {
          LT.counterVal.classList.remove("is-tick-fwd", "is-tick-back");
          void LT.counterVal.offsetWidth;
          LT.counterVal.classList.add(dir > 0 ? "is-tick-fwd" : "is-tick-back");
        }
      }
    }
    if (dir && !reduce.matches) {
      LT.railX = (LT.railX - dir * 60) % 60;
      setRailShift(LT.railX, false);
    }
  }

  function flashExposure() {
    ensureFilmGate();
    if (!LT.flashEl || reduce.matches) return;
    LT.flashEl.classList.remove("is-flashing");
    void LT.flashEl.offsetWidth;
    LT.flashEl.classList.add("is-flashing");
  }

  function openLoupe(card, clientX, clientY) {
    ensureFilmGate();
    var img = card && card.querySelector(".sw-media img");
    if (!img || !LT.loupeEl) return false;
    var r = img.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    LT.imgRect = r;
    LT.imgSrc = img.currentSrc || img.src;
    if (!LT.imgSrc) return false;
    LT.loupeOpen = true;
    LT.loupeEl.style.backgroundImage = 'url("' + LT.imgSrc.replace(/"/g, '\"') + '")';
    LT.loupeEl.style.backgroundSize = (r.width * 2.2).toFixed(1) + "px " + (r.height * 2.2).toFixed(1) + "px";
    LT.loupeEl.classList.add("is-active");
    moveLoupe(clientX, clientY);
    return true;
  }

  function moveLoupe(clientX, clientY) {
    if (!LT.loupeOpen || !LT.loupeEl || !LT.imgRect) return;
    var r = LT.imgRect;
    var rx = clamp(clientX - r.left, 0, r.width);
    var ry = clamp(clientY - r.top, 0, r.height);
    var bx = -(rx * 2.2 - 62);
    var by = -(ry * 2.2 - 62);
    LT.loupeEl.style.backgroundPosition = bx.toFixed(1) + "px " + by.toFixed(1) + "px";
    var ly = Math.max(12, clientY - 96);
    var lx = clamp(clientX - 62, 8, window.innerWidth - 132);
    LT.loupeEl.style.transform = "translate3d(" + lx.toFixed(1) + "px," + ly.toFixed(1) + "px,0) scale(1)";
  }

  function closeLoupe() {
    if (!LT.loupeOpen || !LT.loupeEl) return;
    LT.loupeOpen = false;
    LT.loupeEl.classList.remove("is-active");
    LT.loupeEl.style.transform = "translate3d(-999px,-999px,0) scale(0.74)";
  }

  function renderStack(enterFrom) {
    var stage = $("rv-stage");
    if (!stage) return;
    setFlipped(false, true);
    Array.prototype.slice.call(stage.querySelectorAll(".sw-card, .sw-summary")).forEach(function (n) { n.remove(); });
    S.cards = [];
    syncFromIndex();
    syncFilmGate(0);

    var total = S.queue.length;
    if (!total) { renderEmpty(stage); return; }
    if (S.index >= total) { renderSummary(stage); return; }

    for (var depth = 2; depth >= 0; depth--) {
      var piece = S.queue[S.index + depth];
      if (!piece) continue;
      var card = cardFor(piece, depth);
      stage.appendChild(card);
      depthStyle(card, depth, 0);
      card.classList.toggle("is-top", depth === 0);
      card.setAttribute("aria-hidden", depth === 0 ? "false" : "true");
      if (depth === 0) {
        card.tabIndex = 0;
        bindDrag(card);
        bindBack(card);
      }
      S.cards[depth] = card;
    }

    if (enterFrom && S.cards[0] && !reduce.matches) {
      var top = S.cards[0];
      top.style.transition = "none";
      top.style.transform = enterFrom;
      top.style.opacity = "0.25";
      void top.offsetWidth;
      top.style.transition = "";
      top.classList.add("is-returning");
      top.style.transform = "translate3d(0,0,0) rotate(0deg)";
      top.style.opacity = "1";
      setTimeout(function () { top.classList.remove("is-returning"); }, 600);
    }
  }

  function renderEmpty(stage) {
    var title = S.mode === "status" && S.statusFilter === "outstanding"
      ? "All caught up"
      : "No frames in this view";
    var recentOutstanding = S.mode === "status" && S.statusFilter === "outstanding" && S.scope === "recent";
    var box = el("div", "sw-card sw-summary");
    box.innerHTML =
      '<div class="sw-summary-inner">' +
        '<span class="sw-summary-mark" aria-hidden="true">' + ICON.check + '</span>' +
        '<h3 class="sw-summary-title">' + title + '</h3>' +
        '<div class="sw-summary-actions">' +
          (recentOutstanding
            ? '<button type="button" class="sw-pill sw-pill-strong" data-empty="all">All time</button>'
            : '<button type="button" class="sw-pill sw-pill-strong" data-empty="day">By sheet</button>') +
          '<a class="rv-sum-icon" href="/#reports" aria-label="Reports" title="Reports">' + ICON.reports + '</a>' +
        '</div>' +
      '</div>';
    var allBtn = box.querySelector('[data-empty="all"]');
    if (allBtn) allBtn.addEventListener("click", function () { S.scope = "all"; rebuildQueue(true); });
    var dayBtn = box.querySelector('[data-empty="day"]');
    if (dayBtn) dayBtn.addEventListener("click", function () {
      S.mode = "day";
      if (!S.daySlug && S.editions.length) S.daySlug = S.editions[0].slug;
      rebuildQueue(true);
    });
    stage.appendChild(box);
  }

  function renderSummary(stage) {
    var hearted = 0, site = 0, skipped = 0, none = 0;
    S.queue.forEach(function (p) {
      var st = statusOf(p.code);
      if (st === "site") { site++; hearted++; }
      else if (st === "hearted") hearted++;
      else if (st === "skipped") skipped++;
      else none++;
    });
    var box = el("div", "sw-card sw-summary");
    box.innerHTML =
      '<div class="sw-summary-inner">' +
        '<span class="sw-summary-mark" aria-hidden="true">' + ICON.check + '</span>' +
        '<h3 class="sw-summary-title">' + S.queue.length + ' reviewed</h3>' +
        '<div class="rv-tally" role="list">' +
          '<span class="rv-tally-item rv-tally-heart" role="listitem" aria-label="Hearted ' + hearted + '">' + ICON.heart + '<b>' + hearted + '</b></span>' +
          '<span class="rv-tally-item rv-tally-site" role="listitem" aria-label="For site ' + site + '">' + ICON.site + '<b>' + site + '</b></span>' +
          '<span class="rv-tally-item rv-tally-skip" role="listitem" aria-label="Skipped ' + skipped + '">' + ICON.skip + '<b>' + skipped + '</b></span>' +
        '</div>' +
        '<div class="sw-summary-actions">' +
          '<button type="button" class="sw-pill sw-pill-strong" data-sum="refresh">' + ICON.replay + '<span>Replay</span></button>' +
          '<button type="button" class="rv-sum-icon" data-sum="prev" aria-label="Previous card" title="Previous card">' + ICON.prev + '</button>' +
        '</div>' +
      '</div>';
    box.querySelector('[data-sum="refresh"]').addEventListener("click", function () { rebuildQueue(true); });
    box.querySelector('[data-sum="prev"]').addEventListener("click", goPrev);
    stage.appendChild(box);
  }

  function focusTop() {
    var t = S.cards[0];
    if (t) { try { t.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ---- flip ------------------------------------------------------------------------------- */
  function flipEl(card) { return card && card.querySelector(".sw-flip"); }

  /* v47: drop any inline flip transform/transition so the card can only rest at 0deg or 180deg.
     Never interrupts a flip-back drag that is still following the finger. */
  function healFlip(card) {
    if (!card) card = S.cards && S.cards[0];
    if (!card || card.__rvFlipDrag) return;
    var f = flipEl(card);
    if (!f) return;
    f.classList.remove("is-turning");
    if (f.style.transform || f.style.transition === "none") {
      f.style.transition = "";
      f.style.transform = "";
    }
  }

  function scheduleFlipHeal(card) {
    clearTimeout(S.flipHeal);
    S.flipHeal = setTimeout(function () { healFlip(card); }, 640);
  }

  function setFlipped(on, instant) {
    var card = S.cards[0];
    S.flipped = !!on;
    var app = $("rv-app");
    if (app) app.classList.toggle("is-flipped", S.flipped);
    if (S.flipped && window.__ddLiquid && window.__ddLiquid.remeasure) {
      requestAnimationFrame(function () { window.__ddLiquid.remeasure(); });
    }
    if (!card) return;
    var f = flipEl(card);
    if (instant && f) { f.style.transition = "none"; }
    card.classList.toggle("is-flipped", S.flipped);
    var front = card.querySelector(".sw-front");
    var back = card.querySelector(".sw-back");
    if (front) front.setAttribute("aria-hidden", S.flipped ? "true" : "false");
    if (back) {
      back.setAttribute("aria-hidden", S.flipped ? "false" : "true");
      var fb = back.querySelector(".sw-flipback");
      if (fb) fb.tabIndex = S.flipped ? 0 : -1;
    }
    if (instant && f) { void f.offsetWidth; f.style.transition = ""; }
    scheduleFlipHeal(card);
  }

  function flipToBack() {
    if (S.busy || S.flipped || S.index >= S.queue.length) return;
    var card = S.cards[0];
    if (!card) return;
    healFlip(card);
    setFlipped(true, false);
    vibrate(6);
    var sc = card.querySelector(".sw-back-scroll");
    if (sc) sc.scrollTop = 0;
  }

  function flipBack() {
    if (S.busy || !S.flipped) return;
    var card = S.cards[0];
    healFlip(card);
    setFlipped(false, false);
    vibrate(5);
    focusTop();
  }

  function toggleFlip() { if (S.flipped) flipBack(); else flipToBack(); }

  function bindBack(card) {
    var back = card.querySelector(".sw-back");
    var scroll = card.querySelector(".sw-back-scroll");
    var flipBtn = back && back.querySelector(".sw-flipback");
    if (flipBtn) flipBtn.addEventListener("click", function (ev) { ev.stopPropagation(); flipBack(); });

    /* Status row on back face: set or clear status while keeping card in place */
    back.querySelectorAll(".rv-st-btn").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var next = btn.dataset.setSt;
        setCardStatusInPlace(card.dataset.code, next);
      });
    });

    /* Sideways drag or pull-down at scroll top flips back.
       v47: the back face captures the pointer once a flip-back drag starts, so releasing
       outside the card still ends the drag; a cancel (iOS claims vertical pans) settles the
       card instead of leaving the inline rotateY frozen mid-flip; and a fallback timer
       clears any inline angle that survives. */
    var pid = null, sx = 0, sy = 0, axis = null, fromTop = false, lastX = 0, lastY = 0, t0 = 0, samples = [], captured = false;

    function setDragAngle(dx) {
      var f = flipEl(card);
      if (!f) return;
      card.__rvFlipDrag = true;
      clearTimeout(f.__rvReturnTimer);
      f.classList.remove("is-flip-returning");
      f.classList.add("is-turning");
      f.style.transition = "none";
      /* v56: follow the finger's direction. Left turns toward 70deg, right toward 290deg. */
      f.style.transform = "rotateY(" + (180 + clamp(dx / 2.2, -110, 110)).toFixed(1) + "deg)";
    }
    function clearDragAngle() {
      card.__rvFlipDrag = false;
      var f = flipEl(card);
      if (!f) return;
      f.classList.remove("is-turning");
      f.style.transition = "";
      f.style.transform = "";
    }
    function settleBack(toFront, dir) {
      var f = flipEl(card);
      if (toFront && S.flipped && dir > 0 && f && !S.busy && !reduce.matches) {
        /* v56: a rightward flip-back keeps turning the same way, finishing at 360deg (same face
           as 0deg), then snaps the angle to rest without a visible jump. */
        card.__rvFlipDrag = true;
        f.style.transition = "";
        void f.offsetWidth;
        f.style.transform = "rotateY(360deg)";
        setFlipped(false, false);
        vibrate(5);
        focusTop();
        var done = false;
        var finish = function () {
          if (done) return; done = true;
          f.removeEventListener("transitionend", onEnd);
          f.style.transition = "none";
          f.style.transform = "";
          void f.offsetWidth;
          f.style.transition = "";
          f.classList.remove("is-turning");
          card.__rvFlipDrag = false;
        };
        var onEnd = function (e) { if (e.target === f && e.propertyName === "transform") finish(); };
        f.addEventListener("transitionend", onEnd);
        setTimeout(finish, 620);
        return;
      }
      var wasTurning = !!(f && f.classList.contains("is-turning"));
      clearDragAngle();
      if (toFront && S.flipped) flipBack();
      else {
        healFlip(card);
        if (wasTurning && f && S.flipped && !reduce.matches) {
          f.classList.add("is-flip-returning");
          void f.offsetWidth;
          clearTimeout(f.__rvReturnTimer);
          f.__rvReturnTimer = setTimeout(function () { f.classList.remove("is-flip-returning"); }, 600);
        }
      }
      scheduleFlipHeal(card);
    }

    back.addEventListener("pointerdown", function (ev) {
      if (!S.flipped || pid !== null || (ev.pointerType === "mouse" && ev.button !== 0)) return;
      if (ev.target && ev.target.closest && ev.target.closest("button, a")) return;
      pid = ev.pointerId; sx = lastX = ev.clientX; sy = lastY = ev.clientY;
      axis = null; fromTop = scroll ? scroll.scrollTop <= 1 : true; t0 = performance.now();
      samples = [{ t: t0, x: sx, y: sy }];
    });
    back.addEventListener("pointermove", function (ev) {
      if (pid === null || ev.pointerId !== pid) return;
      var dx = ev.clientX - sx, dy = ev.clientY - sy;
      lastX = ev.clientX; lastY = ev.clientY;
      if (!axis) {
        if (Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy) * 1.2) axis = "x";
        else if (dy > SLOP && fromTop && scroll && scroll.scrollTop <= 1 && dy > Math.abs(dx) * 1.2) axis = "y";
        if (axis && ev.pointerType === "mouse") { try { back.setPointerCapture(pid); captured = true; } catch (e) {} }
      }
      if (!axis) return;
      if (ev.cancelable) ev.preventDefault();
      var now = performance.now();
      samples.push({ t: now, x: lastX, y: lastY });
      while (samples.length > 2 && now - samples[0].t > 90) samples.shift();
      if (axis === "x") setDragAngle(dx);
    });
    function endBack(ev, cancelled) {
      if (pid === null || (ev && ev.pointerId != null && ev.pointerId !== pid)) return;
      var wasAxis = axis;
      pid = null;
      axis = null;
      if (wasAxis !== "x" && wasAxis !== "y") {
        if (card.__rvFlipDrag) settleBack(false);
        return;
      }
      var dx = lastX - sx, dy = lastY - sy;
      var a = samples[0] || { t: t0, x: sx, y: sy }, b = samples[samples.length - 1] || a;
      var dt = Math.max(1, b.t - a.t);
      var vx = Math.abs(b.x - a.x) / dt, vy = (b.y - a.y) / dt;
      var toFront = false;
      if (!cancelled) {
        var limit = flipBackThreshold(card);
        if (wasAxis === "x" && (Math.abs(dx) > limit || (vx > FLICK && Math.abs(dx) >= FLIP_BACK_FLICK_MIN))) toFront = true;
        if (wasAxis === "y" && (dy > limit || (vy > FLICK && dy >= FLIP_BACK_FLICK_MIN))) toFront = true;
      }
      settleBack(toFront, wasAxis === "x" ? dx : 0);
    }
    back.addEventListener("pointerup", function (ev) { endBack(ev, false); });
    back.addEventListener("pointercancel", function (ev) {
      /* Touch scrolling cancels the pointer stream; the touch handlers below keep a pull-down alive. */
      if (ev.pointerType === "touch" && touchPull) { pid = null; return; }
      endBack(ev, true);
    });
    back.addEventListener("lostpointercapture", function (ev) {
      /* Touch pointers are implicitly captured by the touched element and released as soon as
         the gesture is handed off, often right after pointerdown. That is not the end of the
         drag: pointerup / pointercancel / touchend decide it. Only a captured mouse drag that
         loses capture early needs to settle here. */
      if (ev.pointerType !== "mouse" || !captured) return;
      captured = false;
      if (pid !== null) endBack(ev, true);
      else if (card.__rvFlipDrag) settleBack(false);
    });

    /* Pull down at the top: on touch, the browser claims the vertical pan (touch-action: pan-y)
       and cancels pointer events, so track that gesture with touch events instead. */
    var touchPull = false, tSX = 0, tSY = 0, tLastY = 0, tFromTop = false;
    back.addEventListener("touchstart", function (ev) {
      if (!S.flipped || ev.touches.length !== 1) return;
      if (ev.target && ev.target.closest && ev.target.closest("button, a")) return;
      tSX = ev.touches[0].clientX; tSY = tLastY = ev.touches[0].clientY;
      tFromTop = scroll ? scroll.scrollTop <= 1 : true;
      touchPull = false;
    }, { passive: true });
    back.addEventListener("touchmove", function (ev) {
      if (!S.flipped || ev.touches.length !== 1) return;
      var t = ev.touches[0];
      var dx = t.clientX - tSX, dy = t.clientY - tSY;
      tLastY = t.clientY;
      if (!touchPull) {
        if (dy > SLOP && tFromTop && scroll && scroll.scrollTop <= 1 && dy > Math.abs(dx) * 1.2) touchPull = true;
        else if (Math.abs(dx) > Math.abs(dy) || dy < -SLOP) tFromTop = false;
        return;
      }
      if (ev.cancelable) ev.preventDefault();
    }, { passive: false });
    function touchEndPull(cancelled) {
      if (!touchPull) return;
      touchPull = false;
      pid = null; axis = null;
      settleBack(!cancelled && tLastY - tSY > flipBackThreshold(card));
    }
    back.addEventListener("touchend", function () { touchEndPull(false); }, { passive: true });
    back.addEventListener("touchcancel", function () {
      if (touchPull) { touchEndPull(true); return; }
      if (pid === null && card.__rvFlipDrag) settleBack(false);
    }, { passive: true });
    /* Fallback: if the release lands somewhere that never reaches the back face, still settle.
       One pair of window listeners for the page; each render replaces the active card's settler. */
    activeBackEnd = function (ev, cancelled) {
      if (pid === null || ev.pointerId !== pid) return;
      if (cancelled && ev.pointerType === "touch" && touchPull) return;
      endBack(ev, cancelled);
    };
    back.addEventListener("dragstart", function (ev) { ev.preventDefault(); });
  }

  /* ---- actions ---------------------------------------------------------------------------- */
  function current() { return S.queue[S.index]; }

  function announce(msg) {
    var live = $("rv-live");
    if (live) live.textContent = msg;
  }

  function setCardStatusInPlace(code, target) {
    var prev = statusOf(code);
    if (prev === target) return;
    S.undoStack.push({ code: code, prev: prev, next: target });
    S.sessionChanges++;
    vibrate(target === "site" ? [10, 26, 12] : 8);
    persistStatus(code, prev, target);
    var label = target === "none" ? "Cleared status" : "Marked " + STATUS_LABEL[target];
    showToast(label + " · " + code, { canUndo: true, short: target === "none" ? "Cleared" : STATUS_LABEL[target], status: target, code: code });
    announce(label + " on " + code);
  }

  function jumpTo(targetIndex) {
    if (S.busy) return;
    var next = clamp(targetIndex, 0, Math.max(0, S.queue.length - 1));
    if (next === S.index && S.cards[0]) return;
    var dir = next < S.index ? "translate3d(0, -45%, 0)" : "translate3d(0, 28%, 0)";
    S.index = next;
    renderStack(dir);
    focusTop();
  }

  function goPrev() {
    if (S.exit && !S.exit.done) S.exit.finish();
    if (S.busy || S.flipped) return;
    if (S.index <= 0) {
      showToast("At the first card", { canUndo: false });
      return;
    }
    S.index--;
    vibrate(6);
    syncFilmGate(-1);
    renderStack("translate3d(0, -48%, 0)");
    focusTop();
    var p = current();
    if (p) announce("Previous card: " + p.title);
  }

  function undoLast() {
    if (S.exit && !S.exit.done) S.exit.finish();
    if (S.busy) return;
    if (!S.undoStack.length) {
      showToast("Nothing to undo", { canUndo: false });
      return;
    }
    var entry = S.undoStack.pop();
    vibrate([8, 22, 10]);
    syncFilmGate(-1);
    persistStatus(entry.code, entry.next, entry.prev);
    var idx = S.queue.findIndex(function (p) { return p.code === entry.code; });
    if (idx !== -1 && !S.flipped) {
      S.index = idx;
      renderStack("translate3d(0, -42%, 0)");
      focusTop();
    } else {
      syncFromIndex();
    }
    showToast("Undid " + STATUS_LABEL[entry.next] + " → " + STATUS_LABEL[entry.prev] + " (" + entry.code + ")", { canUndo: S.undoStack.length > 0, short: "Undone", undo: true, code: entry.code });
    announce("Undid change on " + entry.code);
  }

  function flyVector(action, release) {
    var w = window.innerWidth, h = window.innerHeight;
    var vx = release ? release.vx : 0, vy = release ? release.vy : 0;
    if (action === "left") return { x: -(w + 180), y: (release ? release.dy : 0) + vy * 120, r: -20 };
    if (action === "right") return { x: w + 180, y: (release ? release.dy : 0) + vy * 120, r: 20 };
    return { x: (release ? release.dx : 0) + vx * 120, y: -(h + 160), r: release ? clamp(release.dx * 0.04, -10, 10) : 0 };
  }

  function commitSwipe(action, release) {
    if (S.busy || S.flipped) return;
    var piece = current();
    if (!piece) return;

    var prev = statusOf(piece.code);
    var target = prev;
    if (action === "left") {
      /* Only mark Skipped if piece has no status; preserve Hearted / For site */
      if (prev === "none") target = "skipped";
    } else if (action === "right") {
      if (prev !== "hearted" && prev !== "site") target = "hearted";
    } else if (action === "up") {
      if (prev !== "site") target = "site";
    }

    if (target !== prev) {
      S.undoStack.push({ code: piece.code, prev: prev, next: target });
      S.sessionChanges++;
      persistStatus(piece.code, prev, target);
      showToast(STATUS_LABEL[target] + " · " + piece.code, { canUndo: true, short: STATUS_LABEL[target], status: target, code: piece.code });
      announce(STATUS_LABEL[target] + " " + piece.title);
    } else {
      announce("Next: " + piece.title);
    }
    vibrate(action === "up" ? [10, 28, 14] : action === "right" ? 12 : 6);
    if (action === "up") { flashExposure(); if (S.cards[0]) S.cards[0].classList.add("is-printing"); }
    if (action === "right" && S.cards[0]) { S.cards[0].classList.add("is-grease-drawing"); S.cards[0].style.setProperty("--gp-off", "0"); }
    syncFilmGate(1);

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
      renderStack();
      if (S.index < S.queue.length) focusTop();
    };
    exit.finish = finish;
    if (!top || reduce.matches || !top.animate) { finish(); return; }
    S.exit = exit;
    for (var d = 1; d < S.cards.length; d++) {
      if (!S.cards[d]) continue;
      S.cards[d].classList.add("is-settling");
      depthStyle(S.cards[d], d - 1, 0);
    }
    var from = getComputedStyle(top).transform;
    if (!from || from === "none") from = "translate3d(0px, 0px, 0px)";
    top.classList.remove("is-top", "is-dragging", "is-armed", "is-armed-undo");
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
    exit.timer = setTimeout(finish, FLY_MS + 600);
  }

  /* ---- front drag ------------------------------------------------------------------------- */
  function decide(dx, dy, vx, vy) {
    var ax = Math.abs(dx), ay = Math.abs(dy);
    var up = -dy, upV = -vy;
    var down = dy, downV = vy;

    /* Downward pull: tier 2 = Undo (longer pull), tier 1 = Previous card */
    if (down > 0 && down >= ax * 0.85) {
      if (down >= DIST_UNDO && S.undoStack.length > 0) return "undo";
      if ((down > DIST_PREV || (downV > VEL && down > FLICK_MIN)) && S.index > 0) return "prev";
      return null;
    }
    /* Upward pull: For site */
    if (up > 0 && up >= ax * 0.8) {
      if (up > DIST_UP || (upV > VEL && up > FLICK_MIN)) return "up";
    }
    /* Sideways: Right = Heart, Left = Skip/Next */
    if (ax >= ay * 0.8) {
      if (dx > DIST || (vx > VEL && dx > FLICK_MIN)) return "right";
      if (dx < -DIST || (vx < -VEL && dx < -FLICK_MIN)) return "left";
    }
    return null;
  }

  function paintDrag(card, dx, dy) {
    /* v73: live grease-pencil stroke draw-on + sprocket rail tracking + print-to-wall mat */
    if (dx > 8) {
      var gp = Math.max(0, 108 * (1 - Math.min(1, dx / 92)));
      card.style.setProperty("--gp-off", gp.toFixed(1));
    } else {
      card.style.setProperty("--gp-off", "108");
    }
    card.classList.toggle("is-printing", dy < -48 && Math.abs(dy) > Math.abs(dx));
    if (!reduce.matches) setRailShift((LT.railX + dx * 0.28) % 60, true);
    var rot = clamp(dx * 0.04, -12, 12);
    var fx = dx * FOLLOW, fy = dy * FOLLOW;
    /* Add gentle rubber resistance beyond DIST_UNDO on downward pull */
    if (dy > DIST_UNDO) fy = DIST_UNDO * FOLLOW + (dy - DIST_UNDO) * 0.32;
    card.style.transform = "translate3d(" + fx.toFixed(1) + "px," + fy.toFixed(1) + "px,0) rotate(" + rot.toFixed(2) + "deg)";

    var ax = Math.abs(dx);
    var pSite = dy < 0 && -dy >= ax * 0.8 ? clamp((-dy - 6) / (DIST_UP * 0.72), 0, 1.25) : 0;
    var pHeart = dx > 0 && !pSite && !(dy > 0 && dy >= ax * 0.85) ? clamp(dx / DIST, 0, 1.25) : 0;
    var pNext = dx < 0 && !pSite && !(dy > 0 && dy >= ax * 0.85) ? clamp(-dx / DIST, 0, 1.25) : 0;

    var pPrev = 0, pUndo = 0;
    if (dy > 0 && dy >= ax * 0.85) {
      if (dy >= DIST_UNDO && S.undoStack.length > 0) {
        pUndo = 1;
        pPrev = 0;
      } else if (S.index > 0) {
        pPrev = clamp((dy - 8) / (DIST_PREV * 0.85), 0, 1.15);
      } else if (S.undoStack.length > 0) {
        pUndo = clamp((dy - 40) / (DIST_UNDO - 40), 0, 0.95);
      }
    }

    card.style.setProperty("--p-heart", pHeart.toFixed(3));
    card.style.setProperty("--p-next", pNext.toFixed(3));
    card.style.setProperty("--p-site", pSite.toFixed(3));
    card.style.setProperty("--p-prev", pPrev.toFixed(3));
    card.style.setProperty("--p-undo", pUndo.toFixed(3));

    var armedUndo = pUndo >= 1;
    var armedMain = !armedUndo && (
      (pSite > 0 && -dy > DIST_UP) ||
      (pHeart > 0 && dx > DIST) ||
      (pNext > 0 && -dx > DIST) ||
      (pPrev > 0 && dy > DIST_PREV)
    );
    if (armedUndo && !card.classList.contains("is-armed-undo")) {
      card.classList.add("is-armed-undo");
      card.classList.remove("is-armed");
      vibrate([10, 22, 12]);
    } else if (!armedUndo && card.classList.contains("is-armed-undo")) {
      card.classList.remove("is-armed-undo");
    }
    if (armedMain && !card.classList.contains("is-armed")) {
      card.classList.add("is-armed");
      vibrate(8);
    } else if (!armedMain && card.classList.contains("is-armed")) {
      card.classList.remove("is-armed");
    }

    var t = clamp(Math.max(pHeart, pNext, pSite), 0, 1);
    for (var d = 1; d < S.cards.length; d++) if (S.cards[d]) depthStyle(S.cards[d], d, t);
  }

  function clearDragPaint(card) {
    card.classList.remove("is-printing", "is-grease-drawing");
    card.style.setProperty("--gp-off", "108");
    setRailShift(LT.railX, false);
    card.style.setProperty("--p-heart", "0");
    card.style.setProperty("--p-next", "0");
    card.style.setProperty("--p-site", "0");
    card.style.setProperty("--p-prev", "0");
    card.style.setProperty("--p-undo", "0");
    card.classList.remove("is-armed", "is-armed-undo");
  }

  function bindDrag(card) {
    var pid = null, sx = 0, sy = 0, dx = 0, dy = 0, dragging = false, samples = [], startT = 0, loupeTimer = 0, usedLoupe = false;
    card.addEventListener("pointerdown", function (ev) {
      if (S.busy || S.flipped || pid !== null || (ev.pointerType === "mouse" && ev.button !== 0)) return;
      pid = ev.pointerId; sx = ev.clientX; sy = ev.clientY; dx = 0; dy = 0; dragging = false;
      startT = performance.now();
      samples = [{ t: startT, x: sx, y: sy }];
      try { card.setPointerCapture(pid); } catch (e) {}
      usedLoupe = false;
      clearTimeout(loupeTimer);
      var onMedia = !!(ev.target && ev.target.closest && ev.target.closest(".sw-media"));
      if (LT.loupeMode && onMedia) {
        usedLoupe = openLoupe(card, sx, sy);
      } else if (onMedia) {
        loupeTimer = setTimeout(function () {
          if (pid !== null && !dragging && !S.flipped) {
            usedLoupe = openLoupe(card, sx, sy);
            if (usedLoupe) vibrate(8);
          }
        }, 240);
      }
    });
    card.addEventListener("pointermove", function (ev) {
      if (pid === null || ev.pointerId !== pid) return;
      dx = ev.clientX - sx; dy = ev.clientY - sy;
      if (usedLoupe) {
        ev.preventDefault();
        moveLoupe(ev.clientX, ev.clientY);
        return;
      }
      if (!dragging && dx * dx + dy * dy > SLOP * SLOP) {
        clearTimeout(loupeTimer);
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
      clearTimeout(loupeTimer);
      if (usedLoupe) {
        usedLoupe = false;
        closeLoupe();
        return;
      }
      if (!wasDrag) {
        /* A press that never crossed the drag slop is a tap, even if the finger lingered. */
        if (!cancelled) flipToBack();
        return;
      }
      var a = samples[0], b = samples[samples.length - 1];
      var dt = Math.max(1, b.t - a.t);
      var vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
      var action = cancelled ? null : decide(dx, dy, vx, vy);
      clearDragPaint(card);
      if (action === "prev") { goPrev(); return; }
      if (action === "undo") { undoLast(); return; }
      if (action) { commitSwipe(action, { dx: dx, dy: dy, vx: vx, vy: vy }); return; }

      for (var k = 1; k < S.cards.length; k++) if (S.cards[k]) depthStyle(S.cards[k], k, 0);
      if (reduce.matches) card.style.transform = "translate3d(0,0,0)";
      else {
        card.classList.add("is-snapping");
        card.style.transform = "translate3d(0,0,0) rotate(0deg)";
        setTimeout(function () { card.classList.remove("is-snapping"); }, 600);
      }
    }
    card.addEventListener("pointerup", function (ev) { release(ev, false); });

    /* Touch fallback for iOS pointer cancellation */
    var touchHeld = false;
    card.addEventListener("touchstart", function (ev) { if (ev.touches.length === 1) touchHeld = true; }, { passive: true });
    card.addEventListener("touchmove", function (ev) {
      if (!touchHeld || pid === null || ev.touches.length !== 1) return;
      var t = ev.touches[0];
      dx = t.clientX - sx; dy = t.clientY - sy;
      if (!dragging && dx * dx + dy * dy > SLOP * SLOP) { dragging = true; card.classList.add("is-dragging"); }
      if (!dragging) return;
      ev.preventDefault();
      var now = performance.now();
      samples.push({ t: now, x: t.clientX, y: t.clientY });
      while (samples.length > 2 && now - samples[0].t > 90) samples.shift();
      paintDrag(card, dx, dy);
    }, { passive: false });
    function touchFinish(cancelled) {
      touchHeld = false;
      if (pid === null) return;
      release({ pointerId: pid }, cancelled);
    }
    card.addEventListener("touchend", function () { touchFinish(false); });
    card.addEventListener("touchcancel", function () { touchFinish(true); });
    card.addEventListener("pointercancel", function (ev) {
      if (ev.pointerType === "touch" && touchHeld && pid !== null) return;
      release(ev, true);
    });
    card.addEventListener("lostpointercapture", function (ev) {
      if (ev.pointerType === "touch" && touchHeld && pid !== null) return;
      release(ev, true);
    });
    card.addEventListener("dragstart", function (ev) { ev.preventDefault(); });
  }

  /* ---- keyboard --------------------------------------------------------------------------- */
  document.addEventListener("keydown", function (ev) {
    if (!S.active || !S.owner) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    var k = ev.key;
    /* Cmd/Ctrl+Z for Undo */
    if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && (k === "z" || k === "Z")) {
      ev.preventDefault();
      undoLast();
      return;
    }
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

    if (k === "Escape") {
      ev.preventDefault();
      if (S.flipped) flipBack();
      else if (window.__ddReviewHost && window.__ddReviewHost.showTab) window.__ddReviewHost.showTab("reports");
      else location.href = "/#reports";
      return;
    }
    if (k === " " || k === "Spacebar" || k === "Enter") {
      if (tag === "BUTTON" || tag === "A") return;
      if (S.index >= S.queue.length) return;
      ev.preventDefault();
      toggleFlip();
      return;
    }
    /* 0-3 set status in place (works on both front and back) */
    if (k === "0" || k === "1" || k === "2" || k === "3") {
      var p = current();
      if (!p) return;
      ev.preventDefault();
      var map = { "0": "none", "1": "skipped", "2": "hearted", "3": "site" };
      setCardStatusInPlace(p.code, map[k]);
      return;
    }
    if (S.flipped) return;

    if (k === "ArrowLeft") { ev.preventDefault(); commitSwipe("left", null); }
    else if (k === "ArrowRight") { ev.preventDefault(); commitSwipe("right", null); }
    else if (k === "ArrowUp") { ev.preventDefault(); commitSwipe("up", null); }
    else if (k === "ArrowDown") { ev.preventDefault(); goPrev(); }
    else if (k === "z" || k === "Z" || k === "Backspace") { ev.preventDefault(); undoLast(); }
  });

  var activeBackEnd = null;
  window.addEventListener("pointerup", function (ev) { if (activeBackEnd) activeBackEnd(ev, false); }, true);
  window.addEventListener("pointercancel", function (ev) { if (activeBackEnd) activeBackEnd(ev, true); }, true);

  window.addEventListener("blur", function () { if (S.owner) healFlip(S.cards && S.cards[0]); });
  document.addEventListener("visibilitychange", function () { if (S.owner && document.hidden) healFlip(S.cards && S.cards[0]); });

  /* ---- controls wiring -------------------------------------------------------------------- */
  /* Related details are separated by spacing, not a dot (D1230-I1). */
  function filtersLabel() {
    if (S.mode === "day") {
      return S.daySlug ? ["Day", editionLabel(S.daySlug, S.reportMap)] : ["By day"];
    }
    var labels = { outstanding: "Outstanding", skipped: "Skipped", hearted: "Hearted", site: "For site" };
    var base = labels[S.statusFilter] || "Outstanding";
    if (S.statusFilter === "outstanding" && S.scope === "all") return [base, "All time"];
    if (S.statusFilter === "outstanding") return [base, "Recent"];
    return [base];
  }

  function paintFiltersLabel() {
    var el = $("rv-filters-label");
    if (!el) return;
    el.textContent = "";
    filtersLabel().forEach(function (part) {
      var span = document.createElement("span");
      span.textContent = part;
      el.appendChild(span);
    });
  }

  function setFiltersOpen(open) {
    document.body.classList.toggle("rv-filters-open", !!open);
    var btn = $("rv-filters-toggle");
    if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && window.__ddLiquid && window.__ddLiquid.remeasure) {
      requestAnimationFrame(function () { window.__ddLiquid.remeasure(); });
    }
  }

  var immersiveMq = window.matchMedia ? window.matchMedia("(max-width: 640px)") : { matches: false };
  var immersiveBound = false;
  function applyImmersive() {
    var loading = $("rv-loading");
    var pendingOwner = !!(loading && !loading.hidden && !document.documentElement.classList.contains("dd-no-owner"));
    var on = !!(immersiveMq.matches && S.active && (S.owner || pendingOwner));
    document.body.classList.toggle("rv-immersive", on);
    if (!on) setFiltersOpen(false);
  }
  function setupImmersive() {
    if (!immersiveBound) {
      immersiveBound = true;
      if (immersiveMq.addEventListener) immersiveMq.addEventListener("change", applyImmersive);
      else if (immersiveMq.addListener) immersiveMq.addListener(applyImmersive);
      var toggle = $("rv-filters-toggle");
      if (toggle) {
        toggle.addEventListener("click", function () {
          setFiltersOpen(!document.body.classList.contains("rv-filters-open"));
        });
      }
    }
    applyImmersive();
  }

  function bindControls() {
    document.querySelectorAll(".rv-seg-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var next = b.dataset.mode;
        if (next === S.mode) return;
        S.mode = next;
        if (S.mode === "day" && !S.daySlug && S.editions.length) S.daySlug = S.editions[0].slug;
        rebuildQueue(true);
      });
    });
    document.querySelectorAll(".rv-pill").forEach(function (b) {
      b.addEventListener("click", function () {
        var next = b.dataset.status;
        if (next === S.statusFilter) return;
        S.statusFilter = next;
        rebuildQueue(true);
      });
    });
    document.querySelectorAll(".rv-scope-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var next = b.dataset.scope;
        if (next === S.scope) return;
        S.scope = next;
        rebuildQueue(true);
      });
    });
    var sel = $("rv-day-select");
    if (sel) sel.addEventListener("change", function () {
      S.daySlug = sel.value;
      rebuildQueue(true);
    });
    document.querySelectorAll(".rv-dock [data-act]").forEach(function (b) {
      b.addEventListener("click", function () {
        var a = b.dataset.act;
        if (a === "prev") goPrev();
        else if (a === "undo") undoLast();
        else if (a === "flipback") flipBack();
        else commitSwipe(a, null);
      });
    });
  }

  /* ---- boot & tab lifecycle (v54) --------------------------------------------------------- */
  var controlsBound = false;
  function applyRouteParams(raw) {
    var day = "", st = "", sc = "";
    if (raw && (raw.day || raw.status || raw.scope)) {
      day = String(raw.day || "").trim();
      st = String(raw.status || "").trim().toLowerCase();
      sc = String(raw.scope || "").trim().toLowerCase();
    } else if (!window.__ddReviewHost) {
      var params = new URLSearchParams(location.search);
      day = (params.get("day") || "").trim();
      st = (params.get("status") || "").trim().toLowerCase();
      sc = (params.get("scope") || "").trim().toLowerCase();
    } else {
      return false;
    }
    if (day) {
      S.mode = "day";
      S.daySlug = day;
      return true;
    }
    if (["outstanding", "skipped", "hearted", "site"].indexOf(st) !== -1) {
      S.mode = "status";
      S.statusFilter = st;
      S.scope = (st === "outstanding" && sc === "all") ? "all" : "recent";
      return true;
    }
    return false;
  }

  function resolveDaySlug() {
    if (S.mode === "day") {
      var clean = S.daySlug.replace(/\.html$/i, "");
      var exists = S.editions.some(function (e) { return e.slug === clean; });
      S.daySlug = exists ? clean : (S.editions[0] ? S.editions[0].slug : "");
    } else if (!S.daySlug && S.editions.length) {
      S.daySlug = S.editions[0].slug;
    }
  }

  function showGate() {
    var loading = $("rv-loading");
    var gate = $("rv-gate");
    var app = $("rv-app");
    if (loading) loading.hidden = true;
    if (app) app.hidden = true;
    if (gate) gate.hidden = false;
    applyImmersive();
  }

  function ensureControls() {
    if (controlsBound) return;
    controlsBound = true;
    bindControls();
    bindToast();
    setupImmersive();
  }

  function boot(params) {
    if (S.booting || S.booted) return;
    S.booting = true;
    ensureControls();
    applyRouteParams(params);

    fetch("/api/review", { cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : { owner: false }; })
      .then(function (rev) {
        if (!rev || !rev.owner) {
          S.owner = false;
          S.booting = false;
          S.booted = true;
          showGate();
          return;
        }
        S.owner = true;
        S.skipped = new Set(Array.isArray(rev.skipped) ? rev.skipped : []);
        return Promise.all([
          fetch("/api/pieces", { cache: "no-store" }).then(function (r) { return r.json(); }),
          fetch("/api/adoptions", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : { adopted: [] }; }),
          fetch("/reports/index.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; })
        ]).then(function (all) {
          var piecesData = all[0] || {};
          var adoptData = all[1] || {};
          var reports = all[2] || [];
          S.pieces = Array.isArray(piecesData.pieces) ? piecesData.pieces : [];
          S.byCode = {};
          S.liked = new Set();
          S.pieces.forEach(function (p) {
            S.byCode[p.code] = p;
            if (p.liked) S.liked.add(p.code);
          });
          S.adopted = new Set(Array.isArray(adoptData.adopted) ? adoptData.adopted : []);
          buildEditions(S.pieces, reports);
          resolveDaySlug();

          var loading = $("rv-loading");
          var gate = $("rv-gate");
          var app = $("rv-app");
          var panel = $("panel-review");
          var skeleton = $("rv-skeleton");
          var fromSkeleton = !!(panel && skeleton && loading && !loading.hidden && getComputedStyle(skeleton).display !== "none");
          var skeletonTime = null;
          if (fromSkeleton && skeleton.getAnimations) {
            skeleton.getAnimations().forEach(function (a) {
              if (a.animationName === "dd-skeleton-move" && a.playState !== "finished") skeletonTime = a.currentTime;
            });
          }
          if (fromSkeleton) panel.classList.add("rv-from-skeleton");
          if (loading) loading.hidden = true;
          if (gate) gate.hidden = true;
          if (app) app.hidden = false;

          S.booting = false;
          S.booted = true;
          applyImmersive();
          rebuildQueue(true);
          if (fromSkeleton && skeletonTime !== null && !reduce.matches) {
            var next = (S.cards && S.cards[0]) || document.querySelector("#rv-stage .sw-card");
            if (next) {
              ["--dd-jd", "--dd-jy", "--dd-jx", "--dd-js", "--dd-jr"].forEach(function (k) {
                var v = skeleton.style.getPropertyValue(k);
                if (v) next.style.setProperty(k, v);
              });
              next.__ddJ = 1;
              next.classList.add("rv-skeleton-next");
              if (next.getAnimations) next.getAnimations().forEach(function (a) {
                if (a.animationName === "dd-skeleton-move") a.currentTime = skeletonTime;
              });
              var endHandoff = function () { next.classList.remove("rv-skeleton-next"); };
              next.addEventListener("animationend", endHandoff, { once: true });
              next.addEventListener("pointerdown", endHandoff, { once: true });
              window.setTimeout(endHandoff, 700);
            }
          }
          if (window.__ddLiquid && window.__ddLiquid.remeasure) {
            requestAnimationFrame(function () { window.__ddLiquid.remeasure(); });
          }
        });
      })
      .catch(function () {
        S.booting = false;
        S.booted = true;
        showGate();
      });
  }

  function activate(params) {
    S.active = true;
    ensureControls();
    if (!S.booted) {
      if (S.booting) applyRouteParams(params);
      else boot(params);
      return;
    }
    applyImmersive();
    if (!S.owner) {
      showGate();
      return;
    }
    var changed = applyRouteParams(params);
    if (changed) {
      resolveDaySlug();
      rebuildQueue(true);
    } else {
      syncControlUI();
      syncUrl();
      focusTop();
    }
    if (window.__ddLiquid && window.__ddLiquid.remeasure) {
      requestAnimationFrame(function () { window.__ddLiquid.remeasure(); });
    }
  }

  function deactivate() {
    S.active = false;
    applyImmersive();
    if (S.owner && S.cards && S.cards[0]) healFlip(S.cards[0]);
  }

  function readyInit() {
    ensureControls();
    if (window.__ddPendingReview) {
      var p = window.__ddPendingReview;
      window.__ddPendingReview = null;
      activate(p);
    } else if (!window.__ddReviewHost) {
      activate(null);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", readyInit);
  else readyInit();

  window.ddReview = {
    activate: activate,
    deactivate: deactivate,
    state: function () {
      return {
        active: S.active,
        owner: S.owner,
        mode: S.mode,
        statusFilter: S.statusFilter,
        scope: S.scope,
        daySlug: S.daySlug,
        index: S.index,
        total: S.queue.length,
        flipped: S.flipped,
        undoCount: S.undoStack.length,
        currentCode: S.queue[S.index] ? S.queue[S.index].code : null,
        currentStatus: S.queue[S.index] ? statusOf(S.queue[S.index].code) : null
      };
    },
    flip: toggleFlip,
    prev: goPrev,
    undo: undoLast,
    setStatus: setCardStatusInPlace,
    commit: function (a) { commitSwipe(a, null); }
  };
})();
