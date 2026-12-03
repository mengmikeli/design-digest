(function () {
  var STORAGE = "design-digest-owner-key";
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

  function returnTo() {
    return location.pathname + location.search + location.hash;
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
      ".dd-auth{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;" +
      "font-size:11px;letter-spacing:0.04em;color:#8a8a8a}" +
      "footer .dd-auth{float:right}" +
      ".dd-auth a{color:#8a8a8a;text-decoration:none;border-bottom:1px solid #262626}" +
      ".dd-auth a:hover{color:#fff;border-bottom-color:#fff}" +
      ".dd-auth-fixed{position:fixed;right:16px;bottom:16px;z-index:20}";
    document.documentElement.appendChild(style);
  }

  function renderAuth(owner) {
    var existing = document.getElementById("dd-auth");
    if (existing) existing.remove();
    var el = document.createElement("span");
    el.id = "dd-auth";
    el.className = "dd-auth";
    if (owner) {
      var out = "/auth/logout?return=" + encodeURIComponent(returnTo() || "/");
      el.innerHTML = 'Signed in · <a href="' + out + '">Sign out</a>';
      var link = el.querySelector("a");
      if (link) {
        link.addEventListener("click", function () { clearKey(); });
      }
    } else {
      var href = "/auth/login?return=" + encodeURIComponent(returnTo() || "/");
      el.innerHTML = '<a href="' + href + '">Sign in with X</a>';
    }
    var footer = document.querySelector("footer");
    if (footer) {
      footer.appendChild(el);
    } else {
      el.className += " dd-auth-fixed";
      document.body.appendChild(el);
    }
  }

  consumeHashKey();
  ensureStyles();
  var hasLegacy = !!getKey();
  hideHearts(!hasLegacy);

  var origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var method = (init && init.method) || (input && input.method) || "GET";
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
    hideHearts(!allowed);
    function paint() {
      renderAuth(allowed);
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", paint);
    } else {
      paint();
    }
  }

  applyOwnerState(false);
  // Legacy key already allowed hearts; still ask /api/me so Sign in / Signed in is right.
  origFetch.call(window, "/api/me", { cache: "no-store", credentials: "same-origin", headers: (function () {
    var h = new Headers();
    var key = getKey();
    if (key) h.set("X-Owner-Key", key);
    return h;
  })() })
    .then(function (res) { return res.ok ? res.json() : { owner: false }; })
    .then(function (data) { applyOwnerState(!!(data && data.owner)); })
    .catch(function () { applyOwnerState(false); });

  window.DDOwner = {
    getKey: getKey,
    hasKey: function () { return !!getKey(); },
    isOwner: function () { return ownerFromSession || !!getKey(); },
    signOut: function () {
      clearKey();
      location.href = "/auth/logout?return=" + encodeURIComponent(returnTo() || "/");
    }
  };
})();
