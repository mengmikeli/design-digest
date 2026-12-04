/*
 * Tab indicator: one glass pill behind the selected tab (Reports | Library | Liked).
 *
 * On a switch the pill glides to the new tab as a liquid: its two edges are separate
 * springs, the edge in the direction of travel is stiff and leads, the other is softer
 * and follows, so the pill stretches while it travels; when the leading edge arrives
 * the pill squashes a little and settles with a soft overshoot. A press squishes it.
 *
 * Only transform moves (translate + scale), so no layout work and no new lens map per
 * frame: glass.js builds the lens map for the pill's resting size and the stretch scales
 * it. The pill follows aria-selected, so keyboard, hash routes, back/forward, clicks and
 * the first paint all go through one path. Reduced motion: it jumps, no stretch, no press.
 *
 * The spring model (analytic damped spring per edge, lead/follow stiffness, volume-ish
 * squash) is written for this site. The idea of a glass lens that travels between options
 * and swells while it moves comes from the tabs of Liquid Glass UI by Bilal Abdullah
 * Gursen (github.com/bilalgursen/liquid-glass, MIT); no code is copied.
 */
(function () {
  "use strict";
  var tabs = document.querySelector('.tabs[role="tablist"]');
  if (!tabs || window.__ddTabs) return;

  var root = document.documentElement;
  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var pill = document.createElement("span");
  pill.className = "tab-pill";
  pill.setAttribute("aria-hidden", "true");
  tabs.insertBefore(pill, tabs.firstChild);
  tabs.classList.add("has-pill");

  var state = { moves: 0, frames: 0, snaps: 0, peakStretch: 1, peakSquash: 0, running: false, target: "" };
  window.__ddTabs = state;

  /* tunables (the settle times come from the --dur-tab tokens in theme.css) */
  var LEAD_ZETA = 0.64;       /* leading edge: stiff, one soft overshoot */
  var TRAIL_ZETA = 0.82;      /* trailing edge: soft, follows */
  var TRAIL_RATIO = 0.6;      /* trailing stiffness as a share of the leading one */
  var MAX_STRETCH = 1.55;     /* the pill never gets wider than this x its resting width while travelling */
  var STRETCH_THIN = 0.22;    /* height lost per unit of stretch (liquid thins as it elongates) */
  var SQUASH_Q = 10;          /* arrival impulse: squash velocity per (arrival px/s / tab width) */
  var PRESS_X = 0.035, PRESS_Y = 0.09;

  function tokenMs(name, fallback) {
    var v = parseFloat(getComputedStyle(root).getPropertyValue(name));
    return v > 0 ? v : fallback;
  }
  var cfg;
  function readTokens() {
    var T = tokenMs("--dur-tab", 520) / 1000;
    var TP = tokenMs("--dur-tab-press", 160) / 1000;
    var wl = 4.6 / (LEAD_ZETA * T);
    cfg = { wl: wl, wt: wl * TRAIL_RATIO, wq: 22, zq: 0.34, wp: 4.6 / (0.7 * TP), zp: 0.7 };
  }
  readTokens();

  /* analytic damped spring; s = {x, v} */
  function spring(s, target, omega, zeta, dt) {
    var d = s.x - target, e, c, n;
    if (zeta >= 0.9995) {
      var b = s.v + omega * d;
      e = Math.exp(-omega * dt);
      s.x = target + (d + b * dt) * e;
      s.v = (s.v - omega * b * dt) * e;
    } else {
      var wd = omega * Math.sqrt(1 - zeta * zeta), zo = zeta * omega;
      var k = (s.v + zo * d) / wd;
      e = Math.exp(-zo * dt); c = Math.cos(wd * dt); n = Math.sin(wd * dt);
      s.x = target + e * (d * c + k * n);
      s.v = e * ((k * wd - zo * d) * c - (zo * k + d * wd) * n);
    }
  }

  var L = { x: 0, v: 0 }, R = { x: 0, v: 0 };   /* the pill's left and right edges, px in .tabs */
  var Q = { x: 0, v: 0 };                        /* arrival squash */
  var P = { x: 0, v: 0 };                        /* press */
  var pressTarget = 0;
  var goal = { l: 0, r: 0, w: 0, h: 0, top: 0 };
  var baseW = 0;                                 /* the pill's CSS width (its lens map is this size) */
  var dir = 1, raf = 0, last = 0, placed = false, arrived = true;
  var selected = null;

  function currentTab() { return tabs.querySelector('.tab[aria-selected="true"]'); }
  var tabsW = 0, slackL = 4, slackR = 4;
  function measure(btn) {
    var inset = parseFloat(getComputedStyle(tabs.parentNode).paddingRight) || 0;
    tabsW = tabs.clientWidth; slackR = Math.max(0, inset - 2);
    goal.l = btn.offsetLeft; goal.w = btn.offsetWidth; goal.r = goal.l + goal.w;
    goal.h = btn.offsetHeight; goal.top = btn.offsetTop;
  }
  function sizePill() {
    /* resting size; changing it is a layout change, so only at rest or on resize */
    pill.style.width = goal.w + "px";
    pill.style.height = goal.h + "px";
    pill.style.top = goal.top + "px";
    baseW = goal.w;
  }
  function paint() {
    var w = Math.max(1, R.x - L.x);
    var stretch = w / baseW;
    var sx = stretch, sy = 1 - STRETCH_THIN * Math.max(0, stretch - 1);
    var q = Math.max(-1.2, Math.min(1.2, Q.x));
    sx *= 1 + 0.05 * q; sy *= 1 - 0.10 * q;
    var p = Math.max(-0.2, Math.min(1.2, P.x));
    sx *= 1 - PRESS_X * p; sy *= 1 - PRESS_Y * p;
    /* keep a pressed pill centred on its position */
    var cx = L.x + (w - w * (1 - PRESS_X * p)) / 2;
    pill.style.transform = "translate3d(" + cx.toFixed(2) + "px,0,0) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
    if (stretch > state.peakStretch) state.peakStretch = stretch;
    if (q > state.peakSquash) state.peakSquash = q;
  }
  function snap() {
    cancelAnimationFrame(raf); state.running = false; raf = 0;
    L.x = goal.l; R.x = goal.r; L.v = R.v = Q.x = Q.v = 0; P.x = P.v = 0;
    sizePill(); paint();
    pill.classList.add("is-placed"); placed = true; arrived = true; state.snaps++;
  }

  /* one step of the motion, dt in seconds; returns true when everything is at rest */
  function advance(dt) {
    state.frames++;
    var lead = dir > 0 ? R : L, trail = dir > 0 ? L : R;
    var lg = dir > 0 ? goal.r : goal.l, tg = dir > 0 ? goal.l : goal.r;
    var prevSide = Math.sign(lead.x - lg);
    var steps = Math.ceil(dt / 0.008), h = dt / steps;
    for (var i = 0; i < steps; i++) {
      spring(lead, lg, cfg.wl, LEAD_ZETA, h);
      spring(trail, tg, cfg.wt, TRAIL_ZETA, h);
      spring(Q, 0, cfg.wq, cfg.zq, h);
      spring(P, pressTarget, cfg.wp, cfg.zp, h);
    }
    var vLead = Math.abs(lead.v);
    /* the overshoot may not leave the bar: the pill stays inside its rim */
    if (L.x < -slackL) { L.x = -slackL; if (L.v < 0) L.v = 0; }
    if (R.x > tabsW + slackR) { R.x = tabsW + slackR; if (R.v > 0) R.v = 0; }
    /* never wider than MAX_STRETCH: the trailing edge is pulled in by the excess */
    var maxW = baseW * MAX_STRETCH, w = R.x - L.x;
    if (w > maxW) { var ex = w - maxW; if (dir > 0) L.x += ex; else R.x -= ex; }
    /* the leading edge reaching its target (first crossing): squash, harder the faster it arrives */
    var side = Math.sign(lead.x - lg);
    if (!arrived && prevSide !== 0 && side !== prevSide) {
      arrived = true;
      Q.v += Math.min(60, vLead / Math.max(1, baseW) * SQUASH_Q);
    }
    paint();
    var rest = Math.abs(L.x - goal.l) < 0.05 && Math.abs(R.x - goal.r) < 0.05 && Math.abs(L.v) < 0.5 && Math.abs(R.v) < 0.5 &&
      Math.abs(Q.x) < 0.004 && Math.abs(Q.v) < 0.05 && Math.abs(P.x - pressTarget) < 0.004 && Math.abs(P.v) < 0.05;
    if (rest) {
      L.x = goal.l; R.x = goal.r; Q.x = 0; P.x = pressTarget;
      if (Math.abs(goal.w - baseW) > 0.5 || Math.abs(goal.h - parseFloat(pill.style.height)) > 0.5) sizePill();
      paint();
    }
    return rest;
  }
  function frame(t) {
    var dt = Math.min(0.034, (t - last) / 1000 || 0.016); last = t;
    if (state.hold) { raf = requestAnimationFrame(frame); return; }   /* tests step it by hand */
    if (advance(dt)) { raf = 0; state.running = false; return; }
    raf = requestAnimationFrame(frame);
  }
  function run() {
    if (raf) return;
    last = performance.now(); state.running = true;
    raf = requestAnimationFrame(frame);
  }

  function moveTo(btn) {
    if (!btn) return;
    selected = btn; state.target = btn.dataset.tab || "";
    measure(btn);
    if (!placed || reduce.matches || document.visibilityState === "hidden") { snap(); return; }
    var toCenter = (goal.l + goal.r) / 2, fromCenter = (L.x + R.x) / 2;
    if (Math.abs(toCenter - fromCenter) < 0.5 && Math.abs(goal.w - (R.x - L.x)) < 0.5) { return; }
    dir = toCenter >= fromCenter ? 1 : -1;
    arrived = false; state.moves++;
    run();
  }
  state.moveTo = moveTo;
  state.advance = advance;
  state.sync = function () { var b = currentTab(); if (b && b !== selected) moveTo(b); };

  /* --- the one source of truth: aria-selected (clicks, keys, hash, back/forward, first paint) --- */
  new MutationObserver(function () { state.sync(); })
    .observe(tabs, { attributes: true, attributeFilter: ["aria-selected"], subtree: true });

  /* start on the click itself, ahead of the view transition's callback */
  tabs.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".tab");
    if (b && b.parentNode === tabs) moveTo(b);
  }, true);

  /* press feedback */
  function release() { pressTarget = 0; if (!reduce.matches && placed) run(); }
  tabs.addEventListener("pointerdown", function (e) {
    if (reduce.matches || !placed || !(e.target.closest && e.target.closest(".tab"))) return;
    pressTarget = 1; run();
  });
  window.addEventListener("pointerup", release, { passive: true });
  window.addEventListener("pointercancel", release, { passive: true });
  tabs.addEventListener("dragstart", release);

  /* keyboard: roving tabindex with arrows, Home and End (activation follows focus) */
  tabs.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k !== "ArrowRight" && k !== "ArrowLeft" && k !== "Home" && k !== "End") return;
    var list = Array.prototype.slice.call(tabs.querySelectorAll(".tab"));
    var i = list.indexOf(document.activeElement);
    if (i < 0) return;
    var n = k === "Home" ? 0 : k === "End" ? list.length - 1 : (i + (k === "ArrowRight" ? 1 : -1) + list.length) % list.length;
    e.preventDefault();
    list[n].focus();
    list[n].click();
  });

  /* resize, fonts and zoom: re-measure and jump (the lens map follows via glass.js) */
  function remeasure() { var b = currentTab(); if (!b) return; selected = b; measure(b); snap(); }
  if (window.ResizeObserver) new ResizeObserver(function () { if (placed) remeasure(); }).observe(tabs);
  window.addEventListener("resize", function () { if (placed) remeasure(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (placed) remeasure(); });
  reduce.addEventListener && reduce.addEventListener("change", function () { if (reduce.matches) remeasure(); });

  function init() { var b = currentTab(); if (b) { selected = b; measure(b); snap(); } }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
