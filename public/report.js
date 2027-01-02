/* Design Digest report page behavior: heart buttons, hold-to-mark ("For site"), and liked count. Loaded by every report page. */
(function () {
  const buttons = Array.from(document.querySelectorAll("button.heart[data-code]"));
  const codes = buttons.map(function (b) { return b.dataset.code; });
  const total = codes.length;
  let liked = new Set();
  let adopted = new Set();

  /* Fallback 3-state stacked label if liquid.js hasn't loaded yet. */
  function setHeartLabel(label, on, isAdopted) {
    if (window.ddHeart && window.ddHeart.setLabel) {
      window.ddHeart.setLabel(label, on, isAdopted);
      return;
    }
    if (!label) return;
    let stack = label.querySelector(".label-stack");
    if (!stack || stack.children.length < 3) {
      label.textContent = "";
      stack = document.createElement("span");
      stack.className = "label-stack";
      stack.setAttribute("aria-hidden", "true");
      ["Heart", "Hearted", "For site"].forEach(function (word) {
        const s = document.createElement("span");
        s.dataset.on = "false";
        s.textContent = word;
        stack.appendChild(s);
      });
      label.appendChild(stack);
    }
    const words = stack.children;
    words[0].dataset.on = !on && !isAdopted ? "true" : "false";
    words[1].dataset.on = on && !isAdopted ? "true" : "false";
    words[2].dataset.on = isAdopted ? "true" : "false";
  }


  /* Darkroom Develop: scroll-into-view negative -> positive, once per session */
  (function () {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = {};
    try { seen = JSON.parse(sessionStorage.getItem("dd-dev-seen") || "{}") || {}; } catch (err) { seen = {}; }
    function save() { try { sessionStorage.setItem("dd-dev-seen", JSON.stringify(seen)); } catch (err) {} }
    const imgs = Array.from(document.querySelectorAll(".cs-sheet img, .piece figure img"));
    const pending = [];
    imgs.forEach(function (img) {
      const src = img.getAttribute("src") || "";
      if (!src || seen[src]) return;
      img.classList.add("dd-dev-neg");
      pending.push(img);
    });
    if (!pending.length) return;

    function developImg(img, delayMs) {
      if (img.__ddDevDone) return;
      img.__ddDevDone = true;
      const src = img.getAttribute("src") || "";
      if (src) { seen[src] = 1; save(); }
      img.style.setProperty("--dev-d", Math.min(delayMs, 330) + "ms");
      function go() {
        requestAnimationFrame(function () {
          requestAnimationFrame(function () { img.classList.add("dd-dev-pos"); });
        });
      }
      if (img.complete && img.naturalWidth > 0) go();
      else {
        img.addEventListener("load", go, { once: true });
        img.addEventListener("error", function () { img.classList.remove("dd-dev-neg"); }, { once: true });
      }
    }

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(function (entries) {
        let batch = 0;
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          io.unobserve(en.target);
          developImg(en.target, batch * 55);
          batch++;
        });
      }, { rootMargin: "0px 0px -24px 0px", threshold: 0.06 });
      pending.forEach(function (img) { io.observe(img); });
    } else {
      pending.forEach(function (img, idx) { developImg(img, idx * 55); });
    }
  })();

  /* Contact Sheet Enlarger: FLIP hero transition from tapped frame to developed print & reverse on close */
  (function () {
    const sheet = document.querySelector(".cs-sheet");
    if (!sheet) return;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
    let modal = null;
    let activeCell = null;
    let closing = false;

    function ensureModal() {
      if (modal) return modal;
      modal = document.createElement("div");
      modal.className = "cs-enlarger";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", "Developed print");
      modal.innerHTML =
        '<div class="cs-enlarger-easel">' +
          '<div class="cs-enlarger-card">' +
            '<div class="cs-enlarger-head">' +
              '<span class="cs-enlarger-code"></span>' +
              '<button type="button" class="cs-enlarger-close" aria-label="Close print">×</button>' +
            '</div>' +
            '<div class="cs-enlarger-mat"><img class="cs-enlarger-img" alt=""></div>' +
            '<div class="cs-enlarger-meta">' +
              '<h3 class="cs-enlarger-title"></h3>' +
              '<p class="cs-enlarger-note"></p>' +
              '<div class="cs-enlarger-actions">' +
                '<a class="cs-enlarger-jump" href="#">Jump to notes ↓</a>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);
      modal.addEventListener("click", function (ev) {
        if (ev.target === modal || (ev.target.closest && ev.target.closest(".cs-enlarger-close"))) closeModal();
      });
      modal.querySelector(".cs-enlarger-jump").addEventListener("click", function () { closeModal(true); });
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" && modal.classList.contains("is-open")) closeModal();
      });
      return modal;
    }

    function computeFlip(fromRect, toRect) {
      if (!fromRect || !toRect || !toRect.width || !toRect.height) return null;
      const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
      const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
      const sx = Math.max(0.12, fromRect.width / toRect.width);
      const sy = Math.max(0.12, fromRect.height / toRect.height);
      return "translate3d(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px,0) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
    }

    /* v76: FLIP runs on the Web Animations API so it is inspectable (and slowable) and always
       completes; every close path (backdrop, ×, Esc, swipe down) reverses the same FLIP. */
    let flipAnim = null;
    let flipRan = 0;

    function thumbRect() {
      const thumbImg = activeCell && (activeCell.querySelector(".cs-thumb-wrap img") || activeCell.querySelector("img"));
      const r = (thumbImg || activeCell) ? (thumbImg || activeCell).getBoundingClientRect() : null;
      return r && r.width ? r : null;
    }

    function runFlip(mat, from, to, duration, easing) {
      if (flipAnim) { try { flipAnim.cancel(); } catch (e) {} flipAnim = null; }
      mat.style.transition = "none";
      mat.style.transform = "";
      const anim = mat.animate([{ transform: from }, { transform: to }], { duration: duration, easing: easing, fill: "both" });
      flipAnim = anim;
      flipRan++;
      mat.dataset.flip = String(flipRan);
      return anim;
    }

    function closeModal(immediate) {
      if (!modal || !modal.classList.contains("is-open") || closing) return;
      closing = true;
      modal.classList.remove("is-meta-in");
      const mat = modal.querySelector(".cs-enlarger-mat");
      const card = modal.querySelector(".cs-enlarger-card");
      const dest = thumbRect();
      if (immediate || (reduce && reduce.matches) || !mat || !dest || !mat.animate) {
        modal.classList.remove("is-open");
        document.body.style.overflow = "";
        closing = false;
        return;
      }
      if (flipAnim) { try { flipAnim.cancel(); } catch (e) {} flipAnim = null; }
      if (card) { card.style.transition = "none"; card.style.transform = ""; }
      const cur = mat.getBoundingClientRect();
      const inv = computeFlip(dest, cur);
      modal.dataset.close = "flip";
      const anim = runFlip(mat, "translate3d(0,0,0) scale(1,1)", inv || "translate3d(0,0,0) scale(1,1)", 300, "cubic-bezier(0.4, 0, 0.2, 1)");
      modal.style.transition = "opacity 140ms ease 150ms";
      modal.classList.add("is-closing");
      modal.classList.remove("is-open");
      const finish = function () {
        if (!closing) return;
        try { anim.cancel(); } catch (e) {}
        if (flipAnim === anim) flipAnim = null;
        modal.classList.remove("is-closing");
        modal.style.transition = "";
        modal.style.transform = "";
        if (mat) { mat.style.transform = ""; mat.style.transition = ""; }
        document.body.style.overflow = "";
        closing = false;
      };
      anim.onfinish = finish;
      setTimeout(finish, 1400);
    }

    function openEnlarger(cell) {
      if (closing) {
        closing = false;
        if (modal) modal.classList.remove("is-closing");
      }
      activeCell = cell;
      const code = cell.getAttribute("data-cs-code") || "";
      const numEl = cell.querySelector(".cs-num");
      const titleEl = cell.querySelector(".cs-title");
      const art = document.querySelector('article[data-code="' + code.replace(/"/g, '\"') + '"]');
      const fullImg = art && art.querySelector("figure img");
      const thumbImg = cell.querySelector(".cs-thumb-wrap img");
      const firstRect = thumbImg ? thumbImg.getBoundingClientRect() : cell.getBoundingClientRect();
      const src = (fullImg && (fullImg.getAttribute("src") || fullImg.src)) || (thumbImg && thumbImg.getAttribute("src")) || "";
      const para = art && art.querySelector("p:not(.kicker):not(.meta)");

      const m = ensureModal();
      const mat = m.querySelector(".cs-enlarger-mat");
      m.querySelector(".cs-enlarger-code").textContent = "ENLARGER · " + (numEl ? numEl.textContent.trim() + " · " : "") + code;
      const im = m.querySelector(".cs-enlarger-img");
      im.src = src;
      im.alt = titleEl ? titleEl.textContent.trim() : code;
      m.querySelector(".cs-enlarger-title").textContent = titleEl ? titleEl.textContent.trim() : code;
      const noteEl = m.querySelector(".cs-enlarger-note");
      noteEl.textContent = para ? para.textContent.replace(/^What you learn\s*/i, "").trim() : "";
      noteEl.hidden = !noteEl.textContent;
      const jump = m.querySelector(".cs-enlarger-jump");
      jump.setAttribute("href", cell.getAttribute("href") || ("#" + code.toLowerCase()));

      m.classList.remove("is-meta-in", "is-closing");
      m.style.transition = "";
      if (flipAnim) { try { flipAnim.cancel(); } catch (e) {} flipAnim = null; }
      mat.style.transition = "none";
      mat.style.transform = "none";
      m.classList.add("is-open");
      document.body.style.overflow = "hidden";

      if (reduce && reduce.matches) {
        m.classList.add("is-meta-in");
        mat.style.transform = "";
        m.dataset.flip = "reduced";
        return;
      }

      const lastRect = mat.getBoundingClientRect();
      const inv = computeFlip(firstRect, lastRect);
      if (inv && mat.animate) {
        const anim = runFlip(mat, inv, "translate3d(0,0,0) scale(1,1)", 380, "cubic-bezier(0.22, 1.08, 0.36, 1)");
        m.dataset.flip = "ran";
        anim.onfinish = function () {
          if (flipAnim === anim) { try { anim.cancel(); } catch (e) {} flipAnim = null; }
          mat.style.transform = "";
        };
      } else {
        m.dataset.flip = "fallback";
        mat.style.transform = "";
      }
      setTimeout(function () {
        if (m.classList.contains("is-open") && !closing) m.classList.add("is-meta-in");
      }, 190);
    }

    /* Swipe down on the print reverses the FLIP back into the tapped thumbnail. */
    let sy = null, sx = 0, dy = 0, st = 0;
    document.addEventListener("pointerdown", function (ev) {
      if (!modal || !modal.classList.contains("is-open") || closing) return;
      if (!modal.contains(ev.target) || (ev.target.closest && ev.target.closest(".cs-enlarger-close, a"))) return;
      sy = ev.clientY; sx = ev.clientX; dy = 0; st = performance.now();
    }, { passive: true });
    document.addEventListener("pointermove", function (ev) {
      if (sy === null || !modal) return;
      dy = ev.clientY - sy;
      const dx = ev.clientX - sx;
      if (dy > 0 && Math.abs(dy) > Math.abs(dx)) {
        const card = modal.querySelector(".cs-enlarger-card");
        if (card) { card.style.transition = "none"; card.style.transform = "translate3d(0," + (dy * 0.6).toFixed(1) + "px,0)"; }
      }
    }, { passive: true });
    function endSwipe() {
      if (sy === null || !modal) return;
      const card = modal.querySelector(".cs-enlarger-card");
      const v = dy / Math.max(1, performance.now() - st);
      sy = null;
      if (dy > 70 || (dy > 30 && v > 0.5)) {
        closeModal();
        if (card) { card.style.transition = ""; card.style.transform = ""; }
      } else if (card) {
        card.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
        card.style.transform = "";
      }
    }
    document.addEventListener("pointerup", endSwipe, { passive: true });
    document.addEventListener("pointercancel", endSwipe, { passive: true });

    sheet.addEventListener("click", function (ev) {
      const cell = ev.target && ev.target.closest ? ev.target.closest(".cs-cell[data-cs-code]") : null;
      if (!cell) return;
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      openEnlarger(cell);
    });
  })();

  function render() {
    const n = codes.filter(function (c) { return liked.has(c); }).length;
    document.querySelectorAll(".cs-cell[data-cs-code]").forEach(function (cell) {
      const c = cell.getAttribute("data-cs-code");
      cell.classList.toggle("is-liked", liked.has(c));
      cell.classList.toggle("is-adopted", adopted.has(c));
    });
    const countEl = document.getElementById("liked-count");
    if (countEl) countEl.textContent = n + " / " + total;
    buttons.forEach(function (btn) {
      const code = btn.dataset.code;
      const on = liked.has(code);
      const isAd = adopted.has(code);
      if (window.ddHeart && window.ddHeart.syncButton) {
        window.ddHeart.syncButton(btn, on, isAd);
      } else {
        btn.classList.toggle("is-liked", on);
        btn.classList.toggle("is-adopted", isAd);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
        btn.setAttribute("aria-label", (isAd ? "Marked for site " : (on ? "Hearted " : "Heart ")) + code);
        setHeartLabel(btn.querySelector(".heart-label"), on, isAd);
      }
    });
  }

  /* Confirmation goes to the shared toast (liquid.js): it pauses while hovered or focused. */
  function flash(btn, text, isError) {
    if (window.ddToast) { window.ddToast(text, isError); return; }
    const row = btn.closest(".heart-row");
    const msg = row && row.querySelector(".save-msg");
    if (!msg) return;
    msg.hidden = false;
    msg.textContent = text;
    msg.classList.toggle("error", !!isError);
    msg.classList.add("show");
  }

  /* The shared top bar. */
  function tabState() {
    try { return JSON.parse(localStorage.getItem("dd-tabs") || "null") || {}; } catch (e) { return {}; }
  }
  function paintTabs(st) {
    const badge = document.querySelector('.topbar [data-tab-badge="reports"]');
    if (badge && st.badge != null) badge.hidden = !st.badge;
  }
  paintTabs(tabState());
  document.querySelectorAll(".topbar a.tab").forEach(function (a) {
    a.addEventListener("click", function (ev) {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      try { sessionStorage.setItem("dd-via-report", a.dataset.tab || "reports"); } catch (e) {}
    });
  });

  async function loadLikes() {
    const [likesRes, adoptRes] = await Promise.all([
      fetch("/api/likes"),
      fetch("/api/adoptions", { cache: "no-store" }).catch(function () { return null; })
    ]);
    if (!likesRes.ok) throw new Error("load failed");
    const data = await likesRes.json();
    const savedCodes = Array.isArray(data.liked) ? data.liked : [];
    liked = new Set(savedCodes.filter(function (c) { return codes.indexOf(c) !== -1; }));
    if (adoptRes && adoptRes.ok) {
      const ad = await adoptRes.json();
      if (ad && ad.owner && Array.isArray(ad.adopted)) {
        adopted = new Set(ad.adopted.filter(function (c) { return codes.indexOf(c) !== -1; }));
      }
    }
    render();
  }

  async function setLike(btn, next) {
    const code = btn.dataset.code;
    const prev = liked.has(code);
    if (next) liked.add(code); else liked.delete(code);
    render();
    if (window.ddHeart && window.ddHeart.animateLike) window.ddHeart.animateLike(btn, next);
    try {
      const res = await fetch("/api/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code, liked: next })
      });
      if (!res.ok) throw new Error("save failed");
      flash(btn, "Saved", false);
    } catch (err) {
      if (prev) liked.add(code); else liked.delete(code);
      render();
      flash(btn, "Couldn't save", true);
    }
  }

  async function setAdopt(btn, next) {
    const code = btn.dataset.code;
    const prevAdopted = adopted.has(code);
    const prevLiked = liked.has(code);
    if (next) {
      adopted.add(code);
      liked.add(code);
    } else {
      adopted.delete(code);
    }
    render();
    if (window.ddHeart) {
      if (next && !prevLiked && window.ddHeart.animateLike) window.ddHeart.animateLike(btn, true);
      if (window.ddHeart.animateAdopt) window.ddHeart.animateAdopt(btn, next);
    }
    try {
      const res = await fetch("/api/adopt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code, adopt: next })
      });
      if (!res.ok) throw new Error("save failed");
      const data = await res.json();
      if (Array.isArray(data.adopted_codes)) {
        adopted = new Set(data.adopted_codes.filter(function (c) { return codes.indexOf(c) !== -1; }));
      }
      if (Array.isArray(data.liked_codes)) {
        liked = new Set(data.liked_codes.filter(function (c) { return codes.indexOf(c) !== -1; }));
      }
      render();
      flash(btn, next ? (prevLiked ? "Marked for site" : "Hearted & marked for site") : "Removed from site list", false);
    } catch (err) {
      if (prevAdopted) adopted.add(code); else adopted.delete(code);
      if (prevLiked) liked.add(code); else liked.delete(code);
      render();
      flash(btn, "Couldn't save", true);
    }
  }

  if (window.ddHeart && window.ddHeart.bindHold) {
    window.ddHeart.bindHold(document, {
      onLike: function (btn) { setLike(btn, !liked.has(btn.dataset.code)); },
      onAdopt: function (btn) { setAdopt(btn, !adopted.has(btn.dataset.code)); }
    });
  } else {
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        setLike(btn, !liked.has(btn.dataset.code));
      });
    });
  }

  /* Media: images load as they come near the viewport and animated WebPs are unloaded once they are well past it
     (the box keeps its size, so nothing shifts), so a long report never has every loop decoding at once. Link-preview
     thumbnails often reuse the same animated file and get the same treatment. */
  const isAnimated = function (src) { return /\.webp(?:$|\?)/i.test(src || ""); };
  const media = Array.from(document.querySelectorAll("img[data-src], img.lp-thumb"));
  media.forEach(function (img) {
    if (!img.dataset.src && img.getAttribute("src")) {
      img.dataset.src = img.getAttribute("src");
      if (isAnimated(img.dataset.src)) img.removeAttribute("src");
    }
    img.decoding = "async";
    img.addEventListener("load", function () { img.classList.add("is-loaded"); img.classList.remove("is-broken"); });
    img.addEventListener("error", function () { if (img.getAttribute("src")) img.classList.add("is-broken"); });
  });
  function thumbFor(src) {
    if (!src || src.indexOf("/reports/media/") !== 0 || src.indexOf("/reports/media/thumbs/") === 0) return "";
    return src.replace("/reports/media/", "/reports/media/thumbs/");
  }
  let pageLoaded = document.readyState === "complete";
  const pendingUpgrades = [];
  function upgradeImg(img) {
    const src = img.dataset.src;
    if (src && img.dataset.inView === "1" && img.getAttribute("src") !== src) img.src = src;
  }
  if (!pageLoaded) {
    window.addEventListener("load", function () {
      pageLoaded = true;
      window.setTimeout(function () {
        while (pendingUpgrades.length) upgradeImg(pendingUpgrades.shift());
      }, 40);
    }, { once: true });
  }
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        const img = entry.target, src = img.dataset.src;
        if (entry.isIntersecting) {
          img.dataset.inView = "1";
          const thumb = !img.classList.contains("lp-thumb") ? thumbFor(src) : "";
          if (thumb && !pageLoaded) {
            if (!img.getAttribute("src")) img.src = thumb;
            if (pendingUpgrades.indexOf(img) === -1) pendingUpgrades.push(img);
          } else if (img.getAttribute("src") !== src) {
            img.src = src;
          }
        } else {
          img.dataset.inView = "0";
          if (isAnimated(src) && img.hasAttribute("src") && !img.classList.contains("lp-thumb")) img.removeAttribute("src");
        }
      });
    }, { rootMargin: "400px 0px", threshold: 0.01 });
    media.forEach(function (img) { io.observe(img); });
  } else {
    media.forEach(function (img) { if (img.getAttribute("src") !== img.dataset.src) img.src = img.dataset.src; });
  }
  render();
  loadLikes().catch(function () {});

  /* v37: shared state API for the swipe review deck (swipe.min.js). Same save paths as the heart buttons,
     so the report page and the deck always agree. Each returns a promise of success. */
  function ownerNow() {
    return !(window.DDOwner && typeof window.DDOwner.isOwner === "function") || window.DDOwner.isOwner();
  }
  /* Writes for one piece run strictly in order, so an Undo that follows a swipe can never
     reach the server before the swipe's own save (which would otherwise land last and win). */
  const chains = {};
  const seqs = {};
  function enqueue(code, job) {
    const prev = chains[code] || Promise.resolve();
    const next = prev.then(job, job);
    chains[code] = next.catch(function () {});
    return next;
  }
  window.ddReport = {
    codes: codes.slice(),
    isOwner: function () { return ownerNow() && !document.documentElement.classList.contains("dd-no-owner"); },
    isLiked: function (code) { return liked.has(code); },
    isAdopted: function (code) { return adopted.has(code); },
    refresh: function () { render(); },
    setLiked: function (code, next) {
      const prev = liked.has(code);
      if (prev === next) return Promise.resolve(true);
      seqs[code] = (seqs[code] || 0) + 1;
      if (next) liked.add(code); else liked.delete(code);
      render();
      return enqueue(code, function () { return setLikedNow(code, next); });
    },
    setAdopted: function (code, next) {
      seqs[code] = (seqs[code] || 0) + 1;
      if (next) { adopted.add(code); liked.add(code); } else { adopted.delete(code); }
      render();
      return enqueue(code, function () { return setAdoptedNow(code, next); });
    }
  };
  function setLikedNow(code, next) {
      const seq = seqs[code];
      return fetch("/api/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code, liked: next })
      }).then(function (res) {
        if (!res.ok) throw new Error("save failed");
        return true;
      }).catch(function () {
        if (seqs[code] !== seq) return false;
        if (next) liked.delete(code); else liked.add(code);
        render();
        if (window.ddToast) window.ddToast("Couldn't save", true);
        return false;
      });
  }
  function setAdoptedNow(code, next) {
      const seq = seqs[code];
      const prevLiked = liked.has(code);
      return fetch("/api/adopt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code, adopt: next })
      }).then(function (res) {
        if (!res.ok) throw new Error("save failed");
        return res.json();
      }).then(function (data) {
        if (seqs[code] !== seq) return true;
        if (Array.isArray(data.adopted_codes)) {
          adopted = new Set(data.adopted_codes.filter(function (c) { return codes.indexOf(c) !== -1; }));
        }
        if (Array.isArray(data.liked_codes)) {
          liked = new Set(data.liked_codes.filter(function (c) { return codes.indexOf(c) !== -1; }));
        }
        render();
        return true;
      }).catch(function () {
        if (seqs[code] !== seq) return false;
        if (next) adopted.delete(code); else adopted.add(code);
        if (next && !prevLiked) liked.delete(code);
        render();
        if (window.ddToast) window.ddToast("Couldn't save", true);
        return false;
      });
  }

  /* v37: swipe review deck, report pages only. */
  (function () {
    const s = document.createElement("script");
    const me = document.querySelector('script[src*="/report.js"]');
    const v = me && (me.getAttribute("src").match(/\?v=\d+/) || [""])[0];
    s.src = "/swipe.min.js" + (v || "");
    s.defer = true;
    document.head.appendChild(s);
  })();
})();
