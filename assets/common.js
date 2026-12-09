/* Shared helpers for the landing page, /web3/ and /web2/: escaping, safe-markdown renderer,
   Latest Update banner, theme toggle and the "Unconfirmed" marker. No dependencies. */
(function () {
  "use strict";
  var PQC = window.PQC = {};

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  PQC.esc = esc;

  /* Marker for claims that rest only on secondary reports (news about a post, etc.). */
  PQC.unconfirmed = function (reason) {
    return ' <span class="unconf" title="' + esc(reason || "Sourced only from secondary reports; not confirmed by a primary source.") + '">Unconfirmed</span>';
  };

  /* Plain text with the inline marker "[unconfirmed]" turned into the Unconfirmed chip (everything else is escaped). */
  PQC.rich = function (text) {
    return String(text == null ? "" : text).split("[unconfirmed]").map(esc).join(PQC.unconfirmed().trim());
  };

  /* Safe markdown subset: paragraphs, "- " bullets, **bold**, `code`, [text](https://url), [unconfirmed] (or {unconfirmed}). */
  PQC.renderMarkdown = function (src) {
    function inline(s) {
      var re = /`([^`]+)`|\[([^\]]+)\]\((https:[^)\s]+)\)|\*\*([^*]+)\*\*|\{unconfirmed\}|\[unconfirmed\]/g;
      var out = "", last = 0, m;
      while ((m = re.exec(s))) {
        out += esc(s.slice(last, m.index));
        if (m[0] === "{unconfirmed}" || m[0] === "[unconfirmed]") {
          out += PQC.unconfirmed();
        } else if (m[1] != null) {
          out += "<code>" + esc(m[1]) + "</code>";
        } else if (m[2] != null) {
          var u = typeof m[3] === "string" && /^https:\/\//i.test(m[3]) ? m[3] : null;
          out += u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(m[2]) + "</a>" : esc(m[0]);
        } else {
          out += "<strong>" + esc(m[4]) + "</strong>";
        }
        last = re.lastIndex;
      }
      return out + esc(s.slice(last));
    }
    var lines = String(src == null ? "" : src).replace(/\r\n/g, "\n").split("\n");
    var html = [], i = 0;
    while (i < lines.length) {
      if (lines[i].trim() === "") { i++; continue; }
      if (/^-\s/.test(lines[i])) {
        var items = [];
        while (i < lines.length && /^-\s/.test(lines[i])) { items.push("<li>" + inline(lines[i].replace(/^-\s/, "")) + "</li>"); i++; }
        html.push("<ul>" + items.join("") + "</ul>");
        continue;
      }
      var para = [];
      while (i < lines.length && lines[i].trim() !== "" && !/^-\s/.test(lines[i])) { para.push(lines[i]); i++; }
      html.push("<p>" + inline(para.join(" ")) + "</p>");
    }
    return html.join("");
  };

  /* Renders the Latest Update banner into `el` from {date,label,markdown}. */
  PQC.renderLatest = function (el, u) {
    if (!el) return;
    if (!u || typeof u.markdown !== "string" || !u.markdown.trim()) { el.hidden = true; el.innerHTML = ""; return; }
    var label = u.label || u.date || "";
    var dt = typeof u.date === "string" ? u.date : "";
    el.hidden = false;
    el.innerHTML =
      '<aside class="latest" aria-labelledby="latest-kicker">' +
        '<div class="latest-head">' +
          '<span class="latest-kicker" id="latest-kicker">Latest Update</span>' +
          (label ? '<time class="latest-date"' + (dt ? ' datetime="' + esc(dt) + '"' : "") + ">" + esc(label) + "</time>" : "") +
        "</div>" +
        '<div class="latest-body" id="latest-body">' + PQC.renderMarkdown(u.markdown) + "</div>" +
        '<button type="button" class="latest-more" id="latest-more" aria-expanded="false" aria-controls="latest-body">Show more</button>' +
      "</aside>";
    var btn = el.querySelector("#latest-more"), box = el.querySelector(".latest");
    if (btn && box) {
      btn.addEventListener("click", function () {
        var open = box.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        btn.textContent = open ? "Show less" : "Show more";
      });
    }
  };

  PQC.fetchJSON = function (path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(path + " → HTTP " + r.status);
      return r.json();
    });
  };

  /* Theme toggle. The key is shared by every page on the same origin, so the choice persists across pages. */
  PQC.setupTheme = function () {
    var root = document.documentElement, btn = document.getElementById("theme-toggle");
    if (!btn) return;
    function syncBtn() { btn.setAttribute("aria-label", root.getAttribute("data-theme") === "dark" ? "Switch to light theme" : "Switch to dark theme"); }
    syncBtn();
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("pqc-theme", next); } catch (e) {}
      syncBtn();
    });
    var bar = document.getElementById("topbar");
    if (bar) window.addEventListener("scroll", function () { bar.classList.toggle("scrolled", window.scrollY > 8); }, { passive: true });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", PQC.setupTheme); else PQC.setupTheme();
})();
