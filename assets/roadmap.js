/* BNBChain Roadmap: live Hooke countdown, phase progress bars, live GitHub PR states and the in-page nav. */
(function () {
  "use strict";
  var TESTNET_TS = 1797834600; // Hooke on BSC Chapel testnet: 2026-12-21 06:30:00 UTC (v1.8.3 / Reth-BSC v1.0.1 release notes)

  function $(id) { return document.getElementById(id); }
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  // Visitor's local time next to the UTC activation time.
  var local = new Date(TESTNET_TS * 1000).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
  all(".js-localtime").forEach(function (el) { el.textContent = " (" + local + " your time)"; });

  // Countdown; after activation the Phase 0 badges switch to "Live on testnet".
  var cd = $("countdown");
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function tick() {
    var left = TESTNET_TS - Math.floor(Date.now() / 1000);
    if (left <= 0) {
      cd.className = "rm-countdown done";
      cd.textContent = "Activation time reached on Chapel testnet. Mainnet: targeted mid to late January 2027.";
      all(".js-hooke-badge").forEach(function (b) { b.className = b.className.replace("s-testnet", "s-live"); b.textContent = "Live on testnet"; });
      all(".js-ms-testnet").forEach(function (li) { li.classList.remove("next"); li.classList.add("done"); });
      return false;
    }
    $("cd-d").textContent = Math.floor(left / 86400);
    $("cd-h").textContent = pad(Math.floor(left % 86400 / 3600));
    $("cd-m").textContent = pad(Math.floor(left % 3600 / 60));
    $("cd-s").textContent = pad(left % 60);
    return true;
  }
  if (cd && tick()) { var iv = setInterval(function () { if (!tick()) clearInterval(iv); }, 1000); }

  // Progress bar per phase: share of items by status.
  var order = [["s-merged", "--c-confirmed"], ["s-live", "--c-partial"], ["s-testnet", "--c-testing"], ["s-demo", "--c-optin"], ["s-draft", "--c-proposed"], ["s-research", "--c-research"], ["s-none", "--c-unknown"]];
  function refreshBars() {
    all(".rm-bar[data-phase]").forEach(function (bar) {
      var sec = $(bar.getAttribute("data-phase")); if (!sec) return;
      var badges = all("#" + sec.id + " .rm-item .rm-badge"), total = badges.length, html = "";
      order.forEach(function (o) {
        var n = badges.filter(function (b) { return b.classList.contains(o[0]); }).length;
        if (n) html += '<i style="width:' + (100 * n / total) + "%;background:var(" + o[1] + ')"></i>';
      });
      bar.innerHTML = html;
      bar.setAttribute("title", total + " items");
    });
  }
  refreshBars();

  // Live GitHub state for key pull requests (public API, unauthenticated). Static text stays if it fails.
  var chips = all(".gh-live[data-gh]");
  var seen = {};
  chips.forEach(function (c) {
    var ref = c.getAttribute("data-gh"); if (seen[ref]) return; seen[ref] = true;
    var m = /^([^/]+)\/([^#]+)#(\d+)$/.exec(ref); if (!m) return;
    fetch("https://api.github.com/repos/" + m[1] + "/" + m[2] + "/pulls/" + m[3], { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (pr) {
        if (!pr) return;
        var state = pr.merged_at ? "merged " + pr.merged_at.slice(0, 10) : (pr.state === "open" ? (pr.draft ? "open draft" : "open") : "closed");
        chips.filter(function (x) { return x.getAttribute("data-gh") === ref; }).forEach(function (x) {
          x.innerHTML = "Live on GitHub: <b>" + state + "</b>"; x.hidden = false;
        });
        var badge = $("gh-live-badge"); if (badge) { badge.textContent = "Live GitHub states loaded"; badge.hidden = false; }
      })
      .catch(function () {});
  });

  // In-page nav highlight.
  var links = all("#nav a"), secs = links.map(function (a) { return document.querySelector(a.getAttribute("href")); });
  function spy() {
    var cur = 0;
    secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top < 140) cur = i; });
    links.forEach(function (a, i) { a.classList.toggle("active", i === cur); });
  }
  addEventListener("scroll", spy, { passive: true }); spy();
})();
