/* Landing page (BNBChain Roadmap): headline stats for the Web3/Web2 cards, and latest-update excerpts where present, read from the same JSON the sections use. */
(function () {
  "use strict";
  var esc = PQC.esc;
  function stat(label, value, note) { return "<div><dt>" + esc(label) + "</dt><dd>" + esc(value) + (note ? "<small>" + esc(note) + "</small>" : "") + "</dd></div>"; }
  function count(rows, fn) { return rows.filter(fn).length; }

  function web3Stats(d) {
    var r = d.rows;
    return stat("Chains", d.chains.length) +
      stat("Components", r.length, d.algorithms.length + " algorithms") +
      stat("Confirmed on mainnet", count(r, function (x) { return x.status === "Confirmed solution"; }), "protocol-level, in production") +
      stat("Proposed", count(r, function (x) { return x.status === "Proposed"; }), "a linked proposal exists");
  }
  function web2Stats(d, probes) {
    var tier = {}; d.statuses.forEach(function (s) { tier[s.id] = s.tier; });
    var r = d.rows;
    var shipped = count(r, function (x) { return x.status === "Default on" || x.status === "Complete" || x.status === "Partially deployed"; });
    var res = probes && probes.results || [];
    var pq = count(res, function (p) { return p.pq_supported; });
    return stat("Companies", d.companies.length, d.segments.length + " segments") +
      stat("Components", r.length) +
      stat("Shipped to users", shipped, "default on, partial or complete") +
      stat("Endpoints on PQ key exchange", res.length ? pq + " / " + res.length : "n/a", "live TLS probe");
  }
  function firstParagraph(md) {
    var p = String(md || "").split(/\n\s*\n/)[0] || "";
    return PQC.renderMarkdown(p);
  }
  function covers(md) {
    var out = [], re = /\*\*([^*]+?):?\*\*/g, m;
    while ((m = re.exec(String(md || "")))) out.push(m[1].replace(/:$/, ""));
    return out.length ? '<p class="llatest-covers"><span class="muted">Covers:</span> ' + out.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join(" ") + "</p>" : "";
  }
  function latestCard(title, u, href, cls) {
    if (!u) return '<div class="llatest ' + cls + '"><h3>' + esc(title) + '</h3><p class="muted">No update published yet.</p></div>';
    return '<div class="llatest ' + cls + '"><h3>' + esc(title) + '</h3>' +
      '<div class="latest-head"><span class="latest-kicker">Latest Update</span><time class="latest-date" datetime="' + esc(u.date) + '">' + esc(u.label || u.date) + "</time></div>" +
      '<div class="llatest-body">' + firstParagraph(u.markdown) + covers(u.markdown) + "</div>" +
      '<a class="llatest-more" href="' + esc(href) + '">Read the full update →</a></div>';
  }

  Promise.all([
    PQC.fetchJSON("data/web3/pqc-status.json"), PQC.fetchJSON("data/web2/pqc-web2.json"),
    PQC.fetchJSON("data/web2/tls-probes.json").catch(function () { return null; }),
    PQC.fetchJSON("data/web3/latest-update.json").catch(function () { return null; }),
    PQC.fetchJSON("data/web2/latest-update.json").catch(function () { return null; })
  ]).then(function (res) {
    var d3 = res[0], d2 = res[1], probes = res[2], l3 = res[3], l2 = res[4];
    function set(id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; }
    set("stats-web3", web3Stats(d3));
    set("stats-web2", web2Stats(d2, probes));
    var newest = [d3.meta.last_updated, d2.meta.last_updated].sort().pop();
    set("last-updated", "Data updated <strong>" + esc(newest) + "</strong>");
    if (document.getElementById("landing-latest")) document.getElementById("landing-latest").innerHTML =
      latestCard("Web3: blockchains", l3, "web3/#latest-update", "") +
      latestCard("Web2: technology companies", l2, "web2/#latest-update", "llatest-2");
  }).catch(function (err) {
    var el = document.getElementById("load-error");
    if (el) { el.hidden = false; el.textContent = "Could not load data (" + err.message + "). If you opened this file directly, serve the folder over HTTP (e.g. python3 -m http.server)."; }
    var lu = document.getElementById("last-updated"); if (lu) lu.textContent = "";
  });
})();
