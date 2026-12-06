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

  /* New badge from localStorage "dd-tabs". A plain click stores "dd-via-report" for the home pill. */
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

  document.querySelectorAll("button.copy-link[data-code]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const code = btn.dataset.code || "";
      const url = location.origin + location.pathname + "#" + code.toLowerCase();
      let write;
      try {
        write = navigator.clipboard.writeText(url);
      } catch (err) {
        write = null;
      } finally {
        const article = btn.closest("article");
        const msg = article ? article.querySelector(".save-msg") : null;
        if (msg) {
          msg.hidden = false;
          msg.textContent = "Copied";
          msg.classList.remove("error");
          msg.classList.add("show");
          const prev = timers.get(btn);
          if (prev) window.clearTimeout(prev);
          timers.set(btn, window.setTimeout(function () { msg.classList.remove("show"); }, 1600));
        }
      }
      if (write && typeof write.catch === "function") write.catch(function () {});
    });
  });
  document.querySelectorAll("img[data-src]").forEach(function (img) {
    img.src = img.dataset.src;
  });
  render();
  loadLikes().catch(function () {});
})();
