/* Design Digest report-page launcher for the unified full-site review deck (/review).
   Loaded by report.js. Owner-only: visitors never see the launcher (hidden by html.dd-no-owner). */
(function () {
  "use strict";
  if (window.__ddSwipe) return;
  window.__ddSwipe = true;

  var ICON_CARDS = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><rect x="7.5" y="3.5" width="12" height="15" rx="3" transform="rotate(8 13.5 11)"/><rect x="4" y="5.5" width="12" height="15" rx="3"/></svg>';

  function editionSlug() {
    var m = (location.pathname || "").match(/\/(?:reports|weekly)\/([^/?#]+?)(?:\.html)?\/?$/i);
    return m ? decodeURIComponent(m[1]) : "";
  }

  function ensureLauncher() {
    var mast = document.querySelector(".masthead");
    if (!mast || mast.querySelector(".swipe-launch-row")) return;
    var count = document.querySelectorAll("article.piece[data-code]").length;
    if (!count) return;
    var slug = editionSlug();
    var href = slug ? "/#review?day=" + encodeURIComponent(slug) : "/#review";
    var row = document.createElement("div");
    row.className = "swipe-launch-row";
    var link = document.createElement("a");
    link.className = "pill-link swipe-launch";
    link.href = href;
    link.addEventListener("click", function (ev) {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      try { sessionStorage.setItem("dd-via-report", "review"); } catch (e) {}
    });
    link.innerHTML = ICON_CARDS + '<span>Swipe review</span><span class="swipe-launch-count">' + count + "</span>";
    link.setAttribute("aria-label", "Swipe review: open this edition's " + count + " pieces in the review deck");
    row.appendChild(link);
    mast.appendChild(row);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ensureLauncher);
  else ensureLauncher();
})();
