/*
 * Liquid glass, the refraction layer.
 *
 * Progressive enhancement over the frosted glass in theme.css. On Chromium with a
 * fine pointer and transparency allowed, the raised cards and the top bar in view
 * get a real lens: backdrop-filter: url(#filter), an SVG feDisplacementMap whose
 * displacement map is drawn here, procedurally, at the element's own size and corner
 * radius (no network, no image files). The rim pulls the backdrop toward the centre in
 * a thin band and brightens it a little; the face stays a light 3px frost. Everything
 * else keeps the frost. Rim model after Liquid Glass UI (MIT), see README notices.
 *
 * The tab indicator pill (.tab-pill, from liquid.js) gets a lens too, inside the cap and
 * right after the bar: its map is built from its layout size, so the stretch while it
 * travels reuses it. The filter pills (.lq-pill) stay frosted: the cap is the budget.
 *
 * It also sets --glass-light, the rim light direction, from the pointer (subtle).
 * Nothing here moves layout, and the page works without it.
 */
(function () {
  "use strict";
  if (window.__ddGlass) return;

  var doc = document.documentElement;
  var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
  var brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  var chromium = brands.length
    ? brands.some(function (b) { return /Chromium/i.test(b.brand); })
    : /Chrome\/\d+/.test(navigator.userAgent) && !/Edge?\//.test(navigator.userAgent);
  var hasBackdrop = !!(window.CSS && CSS.supports && CSS.supports("backdrop-filter", "blur(1px)"));
  var reducedMotion = mq("(prefers-reduced-motion: reduce)");

  var state = { enabled: false, lensed: 0, filters: 0, maps: 0, reason: "", mapMs: 0 };
  window.__ddGlass = state;

  /* ---- pointer light (frost and lens both use the rim) ---- */
  if (!reducedMotion && mq("(pointer: fine)")) {
    var lx = 0.5, ly = 0.3, queued = false, angle = 160;
    window.addEventListener("pointermove", function (e) {
      lx = e.clientX / Math.max(1, window.innerWidth);
      ly = e.clientY / Math.max(1, window.innerHeight);
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        /* 140 to 180 degrees: the light drifts a little toward the pointer */
        var a = Math.round(140 + lx * 30 + ly * 10);
        if (a !== angle) { angle = a; doc.style.setProperty("--glass-light", a + "deg"); }
      });
    }, { passive: true });
  }

  /* ---- lens support gate ---- */
  if (!chromium) { state.reason = "not-chromium"; return; }
  if (!hasBackdrop) { state.reason = "no-backdrop-filter"; return; }
  if (mq("(prefers-reduced-transparency: reduce)")) { state.reason = "reduced-transparency"; return; }
  if (mq("(pointer: coarse)")) { state.reason = "coarse-pointer"; return; }
  if (window.innerWidth <= 640) { state.reason = "small-screen"; return; }

  var SELECTOR = ".report-card, .liked-card, .taught, .empty-state, .glass-2, .topbar-inner, .glass-3, .tab-pill";
  var MAX_LENSED = 6;       /* hard cap on lensed elements at once */
  /* The rim model follows the radial card rim of Liquid Glass UI by Bilal Abdullah Gursen
     (github.com/bilalgursen/liquid-glass, MIT): each point near the edge looks toward the
     centre by a share of the viewport per axis, and the pull falls off as
     (1 - depth / (BAND * half))^CURVE, so it stays in a thin band at the rim and pools
     what lies further in along the edge. Reimplemented here as an SVG displacement map. */
  var PULL = 0.065;         /* full pull at the very edge, share of the viewport per axis */
  var BAND = 0.7;           /* how far in the falloff reaches, share of half the short side */
  var CURVE = 12;           /* falloff exponent: higher keeps the bend tighter to the rim */
  var RIM_GAIN = 0.6;       /* brightens the bent band only (x(1 + gain*k)); the face stays calm */
  var LIFT = 0.72;          /* gamma on the field behind glass only: dim dots come up, black stays black */
  var VIEW_CAP = 1600;      /* viewport size used for the pull is capped, so huge screens do not over-bend */
  var NS = "http://www.w3.org/2000/svg";

  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  var defs = document.createElementNS(NS, "defs");
  svg.appendChild(defs);

  var cache = new Map();    /* key -> { id, node } */
  var lensedEls = new Map();/* element -> key */
  var seq = 0;

  function pullPx() {
    /* bucketed to 40px so small resizes reuse the cached maps */
    var vw = Math.min(VIEW_CAP, Math.round(window.innerWidth / 40) * 40);
    var vh = Math.min(VIEW_CAP, Math.round(window.innerHeight / 40) * 40);
    return { x: Math.round(PULL * vw), y: Math.round(PULL * vh), key: vw + "v" + vh };
  }

  /* Displacement map for a rounded rect of w x h, radius r, at CSS px resolution.
     R/G: the shift toward the centre (128 = none), normalised to S px.
     B: the rim weight k (0..1), used to brighten the bent band. */
  function drawMap(w, h, r, pull, n) {
    /* n: the superellipse exponent of the corners (2 = a circle, R1; 2^1.8 = about 3.5, the site's R2) */
    var t0 = performance.now();
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    var g = c.getContext("2d", { willReadFrequently: true });   /* CPU-backed: no GPU readback in toDataURL */
    var img = g.createImageData(w, h);
    var d = img.data;
    var hx = w / 2, hy = h / 2;
    var rr = Math.min(r, hx, hy);
    var band = BAND * Math.min(hx, hy);
    var S = Math.max(1, pull.x, pull.y);
    for (var j = 0; j < h; j++) {
      var py = j + 0.5 - hy;
      for (var i = 0; i < w; i++) {
        var px = i + 0.5 - hx;
        var qx = Math.abs(px) - (hx - rr);
        var qy = Math.abs(py) - (hy - rr);
        var ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        var sd;                                          /* <0 inside */
        if (n !== 2 && qx > 0 && qy > 0) sd = (Math.pow(Math.pow(qx / rr, n) + Math.pow(qy / rr, n), 1 / n) - 1) * rr;   /* superellipse corner */
        else sd = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - rr;
        var depth = -sd;
        var o = (j * w + i) * 4;
        var sx = 0, sy = 0, k = 0;
        if (depth < band) {
          var t = 1 - Math.max(depth, 0) / band;
          k = Math.pow(t, CURVE);
          /* fade in over the outermost 2px so the very edge stays clean */
          var e = Math.min(1, Math.max(0, (depth + 0.5) / 2));
          k *= e * e * (3 - 2 * e);
          var len = Math.sqrt(px * px + py * py) || 1;
          sx = -px / len * k * pull.x;
          sy = -py / len * k * pull.y;
          /* never look past the centre */
          var mx = 0.8 * Math.abs(px), my = 0.8 * Math.abs(py);
          if (sx > mx) sx = mx; else if (sx < -mx) sx = -mx;
          if (sy > my) sy = my; else if (sy < -my) sy = -my;
        }
        d[o] = Math.round(127.5 + 127.5 * sx / S);
        d[o + 1] = Math.round(127.5 + 127.5 * sy / S);
        d[o + 2] = Math.round(255 * k);
        d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    state.maps++;
    state.mapMs = Math.round((performance.now() - t0) * 10) / 10;
    return { uri: c.toDataURL("image/png"), S: S };
  }

  function el(name, attrs) {
    var n = document.createElementNS(NS, name);
    for (var a in attrs) n.setAttribute(a, attrs[a]);
    return n;
  }

  function buildFilter(id, w, h, r, pull, n) {
    var f = el("filter", { id: id, x: "0", y: "0", width: String(w), height: String(h), filterUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
    var im = el("feImage", { x: "0", y: "0", width: String(w), height: String(h), preserveAspectRatio: "none", result: "map" });
    var m = drawMap(w, h, r, pull, n);
    im.setAttribute("href", m.uri);
    im.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", m.uri);
    f.appendChild(im);
    f.appendChild(el("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: String(2 * m.S), xChannelSelector: "R", yChannelSelector: "G", result: "bent" }));
    var ct = el("feComponentTransfer", { in: "bent", result: "lift" });
    ["feFuncR", "feFuncG", "feFuncB"].forEach(function (fn) { ct.appendChild(el(fn, { type: "gamma", amplitude: "1", exponent: String(LIFT), offset: "0" })); });
    f.appendChild(ct);
    /* rim weight as alpha (white, a = gain * k), then bent * (1 + a): only the band brightens */
    f.appendChild(el("feColorMatrix", { in: "map", type: "matrix", values: "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 " + RIM_GAIN + " 0 0", result: "rim" }));
    f.appendChild(el("feComposite", { in: "lift", in2: "rim", operator: "arithmetic", k1: "1", k2: "1", k3: "0", k4: "0" }));
    return f;
  }

  function lensFor(node) {
    /* layout size, not the painted box: a transform (the tab pill stretching, a card
       entering) must not change which map the element uses */
    var w = node.offsetWidth, h = node.offsetHeight;
    if (w < 60 || h < 28) return null;
    var radius = parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0;
    radius = Math.round(radius);
    /* the corner shape: "superellipse(k)" has exponent 2^k; round (k = 1) and anything unknown is a circle */
    var cs = /superellipse\(\s*(-?[\d.]+)/.exec(getComputedStyle(node).cornerShape || "");
    var n = cs ? Math.min(8, Math.max(1.2, Math.pow(2, parseFloat(cs[1])))) : 2;
    n = Math.round(n * 100) / 100;
    var pull = pullPx();
    var key = w + "x" + h + "r" + radius + "n" + n + "p" + pull.key;
    var hit = cache.get(key);
    if (!hit) {
      var id = "dd-lens-" + (++seq);
      var f = buildFilter(id, w, h, radius, pull, n);
      defs.appendChild(f);
      hit = { id: id, node: f };
      cache.set(key, hit);
      state.filters = cache.size;
    }
    return { key: key, id: hit.id };
  }

  function apply(node) {
    var l = lensFor(node);
    if (!l) return release(node);
    if (lensedEls.get(node) === l.key) return;
    node.style.setProperty("--lens", "url(#" + l.id + ")");
    node.classList.add("is-lensed");
    lensedEls.set(node, l.key);
  }
  function release(node) {
    if (!lensedEls.has(node)) return;
    node.classList.remove("is-lensed");
    node.style.removeProperty("--lens");
    lensedEls.delete(node);
  }
  function sweep() {
    var used = {};
    lensedEls.forEach(function (key) { used[key] = true; });
    cache.forEach(function (v, key) {
      if (!used[key]) { if (v.node.parentNode) v.node.parentNode.removeChild(v.node); cache["delete"](key); }
    });
    state.filters = cache.size;
    state.lensed = lensedEls.size;
  }

  /* ---- which elements get the lens: those near the viewport, nearest first ---- */
  var scheduled = false, fastQueued = false;
  function schedule(fast) {
    /* new cards arriving (a tab or page opening): lens them before the next paint, so nothing shows as
       frost for a moment and then swaps. Scroll and resize stay on idle time: no map-building hitch mid-scroll. */
    if (fast === true && state.enabled) {
      if (fastQueued) return;
      fastQueued = true;
      requestAnimationFrame(function () { fastQueued = false; refresh(); });
      return;
    }
    if (scheduled || !state.enabled) return;
    scheduled = true;
    (window.requestIdleCallback || function (f) { return setTimeout(f, 60); })(refresh);
  }
  function refresh() {
    scheduled = false;
    if (!state.enabled) return;
    var vh = window.innerHeight, mid = vh / 2, margin = vh * 0.35;
    var cand = [];
    document.querySelectorAll(SELECTOR).forEach(function (n) {
      if (n.closest(".glass-2 .glass-2, .glass-2 .liked-card, .glass-2 .report-card")) return;
      var r = n.getBoundingClientRect();
      if (r.width === 0 || r.bottom < -margin || r.top > vh + margin) return;
      var top = n.classList.contains("topbar-inner") ? -2e6 : n.classList.contains("tab-pill") ? -1e6 : 0;
      cand.push({ n: n, d: top + Math.abs((r.top + r.bottom) / 2 - mid) });
    });
    cand.sort(function (a, b) { return a.d - b.d; });
    var keep = new Set(cand.slice(0, MAX_LENSED).map(function (c) { return c.n; }));
    Array.from(lensedEls.keys()).forEach(function (n) { if (!keep.has(n)) release(n); });
    keep.forEach(apply);
    sweep();
  }

  function enable() {
    if (state.enabled) return;
    state.enabled = true;
    state.reason = "";
    document.body.appendChild(svg);
    doc.classList.add("dd-lens");
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function (entries) {
        entries.forEach(function (e) { if (lensedEls.has(e.target)) lensedEls.set(e.target, ""); });
        schedule();
      });
      new MutationObserver(function () {
        document.querySelectorAll(SELECTOR).forEach(function (n) { if (!n.__ddRO) { n.__ddRO = true; ro.observe(n); } });
        schedule(true);
      }).observe(document.body, { childList: true, subtree: true });
      document.querySelectorAll(SELECTOR).forEach(function (n) { n.__ddRO = true; ro.observe(n); });
    }
    /* the first pass runs now, not on idle: arriving on a page the cards are lensed before the first
       frame is shown, so the view transition does not reveal a frost-to-lens swap afterwards */
    refresh();
    schedule();
  }
  function disable(reason) {
    if (!state.enabled) return;
    state.enabled = false;
    state.reason = reason;
    Array.from(lensedEls.keys()).forEach(release);
    sweep();
    doc.classList.remove("dd-lens");
  }
  state.disable = disable;
  state.enable = enable;
  state.refresh = refresh;

  /* Step down when the field renderer reports it is struggling, or the user
     changes the system setting while the page is open. */
  var tm = window.matchMedia("(prefers-reduced-transparency: reduce)");
  if (tm.addEventListener) tm.addEventListener("change", function (e) { e.matches ? disable("reduced-transparency") : enable(); });
  setInterval(function () {
    var h = window.__halftone;
    if (state.stepDown !== false && h && h.quality < 1 && state.enabled) disable("field-step-down");
  }, 2000);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enable);
  else enable();
})();
