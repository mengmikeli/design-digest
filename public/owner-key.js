(function () {
  var STORAGE = "design-digest-owner-key";
  var OWNER_CACHE = "dd-owner-known";
  var AUTH_RETURN = "/#liked";
  var X_ICON = '<svg class="dd-auth-x" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.822L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
  var ownerFromSession = false;

  function getKey() {
    try {
      return localStorage.getItem(STORAGE) || "";
    } catch (e) {
      return "";
    }
  }

  function setKey(value) {
    try {
      localStorage.setItem(STORAGE, value);
    } catch (e) {}
  }

  function clearKey() {
    try {
      localStorage.removeItem(STORAGE);
    } catch (e) {}
    writeOwnerCache(false);
  }

  /* v52: remember owner across same-tab navigations so the Review tab is present on first
     paint. Without this, session-cookie owners flash a 3-tab bar until /api/me returns, and
     cross-document view transitions morph a 3-tab bar into a 4-tab one (banner jump). */
  function readOwnerCache() {
    try { return sessionStorage.getItem(OWNER_CACHE) === "1"; } catch (e) { return false; }
  }
  function writeOwnerCache(owner) {
    try {
      if (owner) sessionStorage.setItem(OWNER_CACHE, "1");
      else sessionStorage.removeItem(OWNER_CACHE);
    } catch (e) {}
  }

  function consumeHashKey() {
    var hash = location.hash || "";
    var match = hash.match(/^#key=([^&]*)/);
    if (!match) return;
    var key = decodeURIComponent(match[1] || "");
    if (key) setKey(key);
    var rest = hash.slice(match[0].length);
    if (rest.charAt(0) === "&") rest = "#" + rest.slice(1);
    else rest = "";
    var next = location.pathname + location.search + rest;
    if (history.replaceState) history.replaceState(null, "", next);
  }

  function isApiUrl(url) {
    return String(url).indexOf("/api/") !== -1;
  }

  function hideHearts(hide) {
    document.documentElement.classList.toggle("dd-no-owner", !!hide);
  }

  function ensureStyles() {
    if (document.getElementById("dd-owner-style")) return;
    var style = document.createElement("style");
    style.id = "dd-owner-style";
    style.textContent =
      "html.dd-no-owner button.heart{display:none!important}" +
      "html.dd-no-owner .heart-label{display:none!important}" +
      "html.dd-no-owner .tab-review{display:none!important}";
    document.documentElement.appendChild(style);
  }

  function authHref(owner) {
    var path = owner ? "/auth/logout" : "/auth/login";
    return path + "?return=" + encodeURIComponent(AUTH_RETURN);
  }

  function renderAuth(owner) {
    var el = document.getElementById("dd-auth");
    if (!el) return;
    var label = owner ? "Sign out" : "Sign in";
    el.innerHTML = '<a class="btn-primary" href="' + authHref(owner) + '">' +
      X_ICON + '<span class="dd-auth-label">' + label + "</span></a>";
    if (owner) {
      var link = el.querySelector("a");
      if (link) link.addEventListener("click", function () { clearKey(); });
    }
  }

  /* v53: a cross-document view transition snapshots the top bar, so the live pill glide into or out of
     /review played hidden behind the snapshot (or showed as a cross-fade). Skip that transition for
     navigations to or from /review; the destination then glides the pill itself. Other navigations keep it. */
  function reviewNav(e) {
    try {
      if (!e.viewTransition) return;
      var here = location.pathname.indexOf("/review") === 0;
      var other = "";
      var act = e.activation;
      if (act) {
        var entry = e.type === "pageswap" ? act.entry : act.from;
        if (entry && entry.url) other = new URL(entry.url, location.href).pathname;
      }
      var there = other.indexOf("/review") === 0;
      if (here || there) e.viewTransition.skipTransition();
    } catch (err) {}
  }
  window.addEventListener("pageswap", reviewNav);
  window.addEventListener("pagereveal", reviewNav);

  consumeHashKey();
  ensureStyles();

  var origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (isApiUrl(url)) {
        init = init ? Object.assign({}, init) : {};
        if (!init.credentials) init.credentials = "same-origin";
        var headers = new Headers(init.headers || (input && input.headers) || undefined);
        var key = getKey();
        if (key) headers.set("X-Owner-Key", key);
        init.headers = headers;
      }
      return origFetch.call(this, input, init);
    };
  }

  function applyOwnerState(owner) {
    ownerFromSession = !!owner;
    var allowed = ownerFromSession || !!getKey();
    writeOwnerCache(allowed);
    hideHearts(!allowed);
    try { window.dispatchEvent(new CustomEvent("dd:owner", { detail: { owner: allowed } })); } catch (e) {}
    function paint() {
      renderAuth(allowed);
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", paint);
    } else {
      paint();
    }
  }

  /* Optimistic first paint: legacy key or a prior confirmed session in this tab. */
  var optimistic = !!getKey() || readOwnerCache();
  hideHearts(!optimistic);
  if (optimistic) {
    try { window.dispatchEvent(new CustomEvent("dd:owner", { detail: { owner: true } })); } catch (e) {}
  }

  origFetch.call(window, "/api/me", { cache: "no-store", credentials: "same-origin", headers: (function () {
    var h = new Headers();
    var key = getKey();
    if (key) h.set("X-Owner-Key", key);
    return h;
  })() })
    .then(function (res) { return res.ok ? res.json() : { owner: false }; })
    .then(function (data) { applyOwnerState(!!(data && data.owner)); })
    .catch(function () { applyOwnerState(!!getKey()); });

  window.DDOwner = {
    getKey: getKey,
    hasKey: function () { return !!getKey(); },
    isOwner: function () { return ownerFromSession || !!getKey(); },
    signOut: function () {
      clearKey();
      location.href = authHref(true);
    }
  };
})();
