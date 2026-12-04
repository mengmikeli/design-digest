/* Design Digest report page behavior: heart buttons and the liked count. Loaded by every report page. */
(function () {
  const buttons = Array.from(document.querySelectorAll("button.heart[data-code]"));
  const codes = buttons.map(function (b) { return b.dataset.code; });
  const total = codes.length;
  let liked = new Set();
  const timers = new Map();

  function render() {
    const n = codes.filter(function (c) { return liked.has(c); }).length;
    document.getElementById("liked-count").textContent = n + " / " + total;
    buttons.forEach(function (btn) {
      const on = liked.has(btn.dataset.code);
      btn.classList.toggle("is-liked", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-label", (on ? "Hearted " : "Heart ") + btn.dataset.code);
      btn.querySelector(".heart-label").textContent = on ? "Hearted" : "Heart";
    });
  }

  function flash(btn, text, isError) {
    const row = btn.closest(".heart-row");
    const msg = row.querySelector(".save-msg");
    msg.hidden = false;
    msg.textContent = text;
    msg.classList.toggle("error", !!isError);
    msg.classList.add("show");
    const prev = timers.get(btn);
    if (prev) window.clearTimeout(prev);
    timers.set(btn, window.setTimeout(function () { msg.classList.remove("show"); }, 1600));
  }

  /* The shared top bar. Its counts and New badge come from what the home page last showed
     (localStorage "dd-tabs"), so the bar reads the same on both pages; the liked count is
     refreshed from /api/likes. A click on a tab, or the brand, leaves a one-shot note for the
     home page ("dd-via-report"): it starts its pill on Reports and glides to the target, and a
     return to Reports puts the list back where you left it. Plain links, so modifier clicks,
     new tabs and no-JS all still work. */
  function tabState() {
    try { return JSON.parse(localStorage.getItem("dd-tabs") || "null") || {}; } catch (e) { return {}; }
  }
  function paintTabs(st) {
    ["library", "liked"].forEach(function (k) {
      const el = document.querySelector('.topbar [data-tab-count="' + k + '"]');
      if (el && st[k] != null) el.textContent = String(st[k]);
    });
    const badge = document.querySelector('.topbar [data-tab-badge="reports"]');
    if (badge && st.badge != null) badge.hidden = !st.badge;
  }
  paintTabs(tabState());
  document.querySelectorAll(".topbar a.brand, .topbar a.tab").forEach(function (a) {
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
    const st = tabState();
    if (st.liked == null) { st.liked = savedCodes.length; st.library = savedCodes.length; paintTabs(st); }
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
  document.querySelectorAll("img[data-src]").forEach(function (img) {
    img.src = img.dataset.src;
  });
  render();
  loadLikes().catch(function () {});
})();
