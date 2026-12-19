/* Design Digest report page behavior: heart buttons and the liked count. Loaded by every report page. */
(function () {
  const buttons = Array.from(document.querySelectorAll("button.heart[data-code]"));
  const codes = buttons.map(function (b) { return b.dataset.code; });
  const total = codes.length;
  let liked = new Set();
  
  function render() {
    const n = codes.filter(function (c) { return liked.has(c); }).length;
    document.getElementById("liked-count").textContent = n + " / " + total;
    buttons.forEach(function (btn) {
      const on = liked.has(btn.dataset.code);
      btn.classList.toggle("is-liked", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-label", (on ? "Hearted " : "Heart ") + btn.dataset.code);
      setHeartLabel(btn.querySelector(".heart-label"), on);
    });
  }

  /* Heart and Hearted stacked in one grid cell (stable-label-swap): the button keeps one width. */
  function setHeartLabel(label, on) {
    if (!label) return;
    let stack = label.querySelector(".label-stack");
    if (!stack) {
      label.textContent = "";
      stack = document.createElement("span");
      stack.className = "label-stack";
      stack.setAttribute("aria-hidden", "true");
      ["Heart", "Hearted"].forEach(function (word) {
        const s = document.createElement("span");
        s.dataset.on = "false";
        s.textContent = word;
        stack.appendChild(s);
      });
      label.appendChild(stack);
    }
    const words = stack.children;
    words[0].dataset.on = on ? "false" : "true";
    words[1].dataset.on = on ? "true" : "false";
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

  /* The shared top bar. Its New badge comes from what the home page last showed
     (localStorage "dd-tabs"), so the bar reads the same on both pages. A click on a tab leaves a one-shot note for the
     home page ("dd-via-report"): it starts its pill on Reports and glides to the target, and a
     return to Reports puts the list back where you left it. Plain links, so modifier clicks,
     new tabs and no-JS all still work. */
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
    const res = await fetch("/api/likes", { cache: "no-store" });
    if (!res.ok) throw new Error("load failed");
    const data = await res.json();
    const savedCodes = Array.isArray(data.liked) ? data.liked : [];
    liked = new Set(savedCodes.filter(function (c) { return codes.indexOf(c) !== -1; }));
    render();
  }

  async function setLike(btn, next) {
    const code = btn.dataset.code;
    const prev = liked.has(code);
    if (next) liked.add(code); else liked.delete(code);
    render();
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

  buttons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      setLike(btn, !liked.has(btn.dataset.code));
    });
  });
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
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        const img = entry.target, src = img.dataset.src;
        if (entry.isIntersecting) { if (img.getAttribute("src") !== src) img.src = src; }
        else if (isAnimated(src) && img.hasAttribute("src")) img.removeAttribute("src");
      });
    }, { rootMargin: "400px 0px", threshold: 0.01 });
    media.forEach(function (img) { io.observe(img); });
  } else {
    media.forEach(function (img) { if (img.getAttribute("src") !== img.dataset.src) img.src = img.dataset.src; });
  }
  render();
  loadLikes().catch(function () {});
})();
