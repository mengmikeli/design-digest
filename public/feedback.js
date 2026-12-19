/* Design Digest weekly "Tune next week" panel. Owner only: rendered after /api/feedback confirms the owner
   (session cookie or owner key, sent by owner-key.js). Visitors get nothing from this script; the page's one-line
   .tuned-note stays as the only public trace. State persists in D1 through POST /api/feedback (owner only). */
(function () {
  var root = document.getElementById("feedback");
  var dataEl = document.getElementById("dd-feedback-data");
  if (!root || !dataEl) return;
  var data;
  try { data = JSON.parse(dataEl.textContent || "{}"); } catch (e) { return; }
  var week = data.week;
  if (!week) return;
  var COLLAPSE_KEY = "dd-fb-collapsed";
  var state = { topics: {}, creators: {}, note: "" };
  var statusTimer = 0;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  /* Saved / Cleared / Note saved / errors go to the shared toast (liquid.js), which pauses while
     hovered or focused. The inline status stays as the fallback when the toast is unavailable. */
  function status(text, isError) {
    if (window.ddToast) { window.ddToast(text, isError); return; }
    var s = root.querySelector(".fb-status");
    if (!s) return;
    s.textContent = text;
    s.classList.toggle("error", !!isError);
    window.clearTimeout(statusTimer);
    if (!isError) statusTimer = window.setTimeout(function () { s.textContent = ""; }, 1800);
  }

  /* Show and Hide stacked in one grid cell (stable-label-swap), so the toggle keeps one width. */
  function setToggleLabel(toggle, open) {
    var stack = toggle.querySelector(".label-stack");
    if (!stack) {
      toggle.textContent = "";
      stack = el("span", { class: "label-stack", "aria-hidden": "true" }, [
        el("span", { "data-on": "false", text: "Hide" }),
        el("span", { "data-on": "false", text: "Show" })
      ]);
      toggle.appendChild(stack);
    }
    stack.children[0].setAttribute("data-on", open ? "true" : "false");
    stack.children[1].setAttribute("data-on", open ? "false" : "true");
  }

  function post(payload) {
    payload.week = week;
    return fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) { if (!res.ok) throw new Error("save failed"); return res.json(); });
  }

  function paintGroup(group, value) {
    group.querySelectorAll("button[data-value]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.value === value ? "true" : "false");
    });
  }

  function choiceGroup(kind, key, label, choices, meta) {
    var group = el("div", { class: "fb-choices", role: "group", "aria-label": label });
    choices.forEach(function (c) {
      var b = el("button", { type: "button", class: "filter fb-btn", "data-value": c[0], "aria-pressed": "false", text: c[1] });
      b.addEventListener("click", function () {
        var store = kind === "topic" ? state.topics : state.creators;
        var prev = store[key] || "";
        var next = prev === c[0] ? "" : c[0];   // pressing the chosen one again clears it
        store[key] = next;
        paintGroup(group, next);
        post({ kind: kind, key: key, value: next, meta: meta }).then(function () {
          status(next ? "Saved" : "Cleared");
        }).catch(function () {
          store[key] = prev;
          paintGroup(group, prev);
          status("Couldn't save", true);
        });
      });
      group.appendChild(b);
    });
    group.dataset.kind = kind;
    group.dataset.key = key;
    return group;
  }

  function build() {
    root.textContent = "";
    var collapsed = false;
    try { collapsed = localStorage.getItem(COLLAPSE_KEY) === "1"; } catch (e) {}
    var toggle = el("button", { type: "button", class: "fb-toggle", "aria-expanded": collapsed ? "false" : "true", "aria-controls": "fb-body" });
    setToggleLabel(toggle, !collapsed);
    var head = el("div", { class: "fb-head" }, [
      el("h2", { id: "fb-title", text: data.title || "Tune next week" }),
      el("p", { class: "fb-intro", text: data.intro || "" }),
      el("span", { class: "fb-status", role: "status", "aria-live": "polite" }),
      toggle
    ]);
    var body = el("div", { class: "fb-body", id: "fb-body" });
    if (collapsed) body.hidden = true;
    toggle.addEventListener("click", function () {
      var open = body.hidden;
      body.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      setToggleLabel(toggle, open);
      try { localStorage.setItem(COLLAPSE_KEY, open ? "0" : "1"); } catch (e) {}
    });


    var list = el("ul", { class: "fb-topics" });
    (data.topics || []).forEach(function (t) {
      var chips = el("span", { class: "fb-chips" });
      (t.chips || []).slice(0, 3).forEach(function (c) {
        var a = el("a", { class: "fb-chip", href: c.href, title: c.label });
        a.appendChild(el("img", { src: c.thumb, alt: c.label, width: "28", height: "28", loading: "lazy", decoding: "async" }));
        chips.appendChild(a);
      });
      var line = el("p", { class: "fb-line" }, [
        el("span", { class: "fb-dir fb-dir-" + (t.dir === "down" ? "down" : "up"), text: t.dir === "down" ? "Less lately" : "More lately" }),
        el("span", { class: "fb-text", text: t.line })
      ]);
      var group = choiceGroup("topic", t.id, t.short || t.line, [["more", "More"], ["less", "Less"], ["fine", "Fine"]],
        { tags: t.tags || [], label: t.short || t.line, section: t.section || "" });
      list.appendChild(el("li", { class: "fb-row" }, [line, el("div", { class: "fb-ctrl" }, [chips, group])]));
    });
    body.appendChild(list);

    if ((data.creators || []).length) {
      var makers = el("ul", { class: "fb-makers", "aria-label": "Makers" });
      data.creators.forEach(function (c) {
        var who = el("a", { class: "fb-maker-name", href: "https://x.com/" + c.handle, text: "@" + c.handle });
        var g = choiceGroup("creator", c.handle, "@" + c.handle, [["more", "Follow more"], ["less", "Less"]], { tags: [], label: c.line || "", section: c.section || "" });
        var li = el("li", { class: "fb-maker" }, [who, g]);
        if (c.line) who.title = c.line;
        makers.appendChild(li);
      });
      body.appendChild(el("p", { class: "fb-sub", text: data.creators_label || "Makers this week" }));
      body.appendChild(makers);
    }

    var ta = el("textarea", { id: "fb-note-text", class: "fb-note-text", rows: "1", maxlength: "500", placeholder: data.note_placeholder || "Anything to see more or less of, in your own words" });
    var count = el("span", { class: "fb-count", "aria-live": "off", text: "0 / 500" });
    var save = el("button", { type: "submit", class: "filter fb-save", text: "Save" });
    var form = el("form", { class: "fb-note" }, [
      el("label", { for: "fb-note-text", class: "fb-sub", text: "Tell the algorithm anything" }),
      el("div", { class: "fb-note-line" }, [ta, el("div", { class: "fb-note-side" }, [save, count])])
    ]);
    ta.addEventListener("input", function () {
      count.textContent = ta.value.length + " / 500";
      ta.classList.toggle("has-text", ta.value.length > 0);
    });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var text = ta.value.slice(0, 500);
      save.disabled = true;
      post({ kind: "note", key: "note", value: text }).then(function () {
        state.note = text;
        status(text ? "Note saved" : "Note cleared");
      }).catch(function () { status("Couldn't save", true); }).then(function () { save.disabled = false; });
    });
    body.appendChild(form);

    root.appendChild(head);
    root.appendChild(body);
    root.setAttribute("aria-labelledby", "fb-title");
    root.hidden = false;
    document.documentElement.classList.add("dd-fb-owner");
  }

  function apply() {
    root.querySelectorAll(".fb-choices").forEach(function (g) {
      var store = g.dataset.kind === "topic" ? state.topics : state.creators;
      paintGroup(g, store[g.dataset.key] || "");
    });
    var ta = root.querySelector(".fb-note-text");
    if (ta) {
      ta.value = state.note || "";
      ta.classList.toggle("has-text", ta.value.length > 0);
      root.querySelector(".fb-count").textContent = ta.value.length + " / 500";
    }
  }

  fetch("/api/feedback?week=" + encodeURIComponent(week), { cache: "no-store" })
    .then(function (res) { return res.ok ? res.json() : { owner: false }; })
    .then(function (d) {
      if (!d || !d.owner) return;   // visitors: no panel, no state
      state.topics = d.topics || {};
      state.creators = d.creators || {};
      state.note = d.note || "";
      build();
      apply();
    })
    .catch(function () {});
})();
