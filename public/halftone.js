(function () {
  /**
   * Duration of one full drift cycle, in milliseconds.
   * The field eases through a complete noise loop over this many ms.
   * Raise it to slow the motion; 300000 is five minutes.
   */
  var HALFTONE_CYCLE_MS = 300000;

  var HALFTONE_FPS = 16;
  var SPACING = 13;
  var MAX_DOT = 0.78;
  var MIN_DOT = 0.22;
  var FREQUENCY = 0.018;
  var FLOW = 1.05;
  var BAND = 0.62;
  var MAX_DPR = 1.5;
  var CONTENT_WIDTH = 820;
  // Visibility in the main text column (1 = same as margins). Never near 0.
  var CONTENT_FADE = 0.72;

  function fade(t) {
    return t * t * (3 - 2 * t);
  }

  function hash3(ix, iy, iz) {
    var n = (ix * 374761393 + iy * 668265263 + iz * 1274126177) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function noise3(x, y, z) {
    var ix = Math.floor(x);
    var iy = Math.floor(y);
    var iz = Math.floor(z);
    var fx = x - ix;
    var fy = y - iy;
    var fz = z - iz;
    var ux = fade(fx);
    var uy = fade(fy);
    var uz = fade(fz);
    function at(dx, dy, dz) {
      return hash3(ix + dx, iy + dy, iz + dz);
    }
    var x00 = at(0, 0, 0) + (at(1, 0, 0) - at(0, 0, 0)) * ux;
    var x10 = at(0, 1, 0) + (at(1, 1, 0) - at(0, 1, 0)) * ux;
    var x01 = at(0, 0, 1) + (at(1, 0, 1) - at(0, 0, 1)) * ux;
    var x11 = at(0, 1, 1) + (at(1, 1, 1) - at(0, 1, 1)) * ux;
    var y0 = x00 + (x10 - x00) * uy;
    var y1 = x01 + (x11 - x01) * uy;
    return y0 + (y1 - y0) * uz;
  }

  function fbm(x, y, z) {
    var sum = 0;
    var amp = 0.55;
    var norm = 0;
    var i;
    for (i = 0; i < 4; i++) {
      sum += amp * noise3(x, y, z);
      norm += amp;
      x = x * 2.07 + 11.3;
      y = y * 2.07 - 3.7;
      z = z * 1.83 + 1.9;
      amp *= 0.48;
    }
    return sum / norm;
  }

  function field(x, y, phase) {
    var px = x * FREQUENCY;
    var py = y * FREQUENCY;
    var z = phase * 2;
    var wx = fbm(px * 0.55, py * 0.55, z) - 0.5;
    var wy = fbm(px * 0.55 + 4.8, py * 0.55 - 2.1, z + 0.4) - 0.5;
    var n = fbm(px + wx * FLOW * 1.8, py + wy * FLOW * 1.8, z * 0.65);
    var centered = (n - 0.5) * 2;
    var ribbon = Math.exp(-(centered * centered) / (BAND * BAND));
    var swell = 0.7 + 0.3 * fbm(px * 0.32, py * 0.32, z * 0.45);
    return Math.max(0, Math.min(1, ribbon * swell));
  }

  function prefersReduced() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }

  function boot() {
    var existing = document.getElementById("dd-halftone");
    var canvas = existing || document.createElement("canvas");
    canvas.id = "dd-halftone";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block;transform:translateZ(0);-webkit-transform:translateZ(0);";
    if (!existing) {
      if (!document.body) return;
      document.body.insertBefore(canvas, document.body.firstChild);
    }

    var ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) return;

    var dpr = 1;
    var cssW = 0;
    var cssH = 0;
    var timer = 0;
    var watchdog = 0;
    var lastDraw = 0;
    var phase0 = 0.17;

    function resize(force) {
      var w = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
      var h = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
      var nextDpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      var nextW = Math.max(1, Math.floor(w * nextDpr));
      var nextH = Math.max(1, Math.floor(h * nextDpr));
      if (!force && w === cssW && h === cssH && canvas.width === nextW && canvas.height === nextH) {
        return false;
      }
      dpr = nextDpr;
      cssW = w;
      cssH = h;
      canvas.width = nextW;
      canvas.height = nextH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    }

    function contentVignette(x, y) {
      var mid = cssW / 2;
      var half = CONTENT_WIDTH / 2;
      var dx = Math.max(0, Math.abs(x - mid) - (half - 40));
      var edge = fade(Math.min(1, dx / 180));
      var inColumn = 1 - edge;
      return 1 - inColumn * (1 - CONTENT_FADE);
    }

    function draw(phase) {
      if (!cssW || !cssH) resize(true);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, cssW, cssH);
      var space = SPACING;
      var maxR = space * MAX_DOT * 0.5;
      var minR = maxR * MIN_DOT;
      var cols = Math.ceil(cssW / space) + 2;
      var rows = Math.ceil(cssH / space) + 2;
      var ox = (cssW - (cols - 1) * space) / 2;
      var oy = (cssH - (rows - 1) * space) / 2;
      var r, c, x, y, tone, radius, a, vig;
      ctx.fillStyle = "#b7c4d0";
      for (r = 0; r < rows; r++) {
        y = oy + r * space;
        for (c = 0; c < cols; c++) {
          x = ox + c * space;
          tone = field(x, y, phase);
          vig = contentVignette(x, y);
          radius = minR + (maxR - minR) * tone;
          a = (0.12 + 0.34 * tone) * vig;
          if (a < 0.04 || radius < 0.25) continue;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      lastDraw = Date.now();
    }

    function phaseAt(now) {
      return (now / HALFTONE_CYCLE_MS + phase0) % 1;
    }

    function paint() {
      resize(false);
      draw(prefersReduced() ? phase0 : phaseAt(Date.now()));
    }

    function tick() {
      timer = 0;
      if (!document.hidden && !prefersReduced()) {
        paint();
      }
      if (!prefersReduced()) {
        timer = window.setTimeout(tick, 1000 / HALFTONE_FPS);
      }
    }

    function startLoop() {
      if (prefersReduced()) {
        paint();
        return;
      }
      if (timer) return;
      timer = window.setTimeout(tick, 0);
    }

    function onResume() {
      paint();
      startLoop();
    }

    resize(true);
    paint();
    startLoop();

    window.addEventListener("resize", onResume, { passive: true });
    window.addEventListener("orientationchange", onResume, { passive: true });
    window.addEventListener("pageshow", onResume, { passive: true });
    window.addEventListener("focus", onResume, { passive: true });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) onResume();
    });

    if (window.matchMedia) {
      try {
        var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        var onMq = function () {
          if (prefersReduced()) {
            if (timer) {
              window.clearTimeout(timer);
              timer = 0;
            }
            paint();
          } else {
            startLoop();
          }
        };
        if (mq.addEventListener) mq.addEventListener("change", onMq);
        else if (mq.addListener) mq.addListener(onMq);
      } catch (e) {}
    }

    if (watchdog) window.clearInterval(watchdog);
    watchdog = window.setInterval(function () {
      if (prefersReduced() || document.hidden) return;
      if (Date.now() - lastDraw > 2500) {
        if (timer) {
          window.clearTimeout(timer);
          timer = 0;
        }
        onResume();
      }
    }, 2000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.HALFTONE_CYCLE_MS = HALFTONE_CYCLE_MS;
})();
