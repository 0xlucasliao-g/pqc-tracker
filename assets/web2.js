/* Web2 Post-Quantum Readiness Tracker: renders data/pqc-web2.json + data/tls-probes.json client-side. No dependencies. */
(function () {
  "use strict";

  // least ready last
  var STATUS_ORDER = ["Not required", "Complete", "Default on", "Partially deployed", "Available (opt-in)", "Testing", "Proposed", "In research", "Unknown", "No solution"];
  var STATUS_COLOR = { "Complete": "#065f46", "Default on": "#16a34a", "Partially deployed": "#65a30d", "Available (opt-in)": "#0891b2", "Testing": "#7c3aed", "Proposed": "#2563eb", "In research": "#f59e0b", "Unknown": "#64748b", "No solution": "#dc2626", "Not required": "#2f6f60" };
  var TIER_ORDER = ["shipped", "available", "announced", "none"];
  var VULN_LABEL = { shor: "Shor-broken", grover: "Grover-weakened", unknown: "Unknown" };
  var state = { data: null, changelog: null, probes: null, latest: null, sortKey: null, sortDir: 1, active: null, seg: "", tl: "" };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeUrl(u) { return typeof u === "string" && /^https?:\/\//i.test(u) ? u : null; }
  function link(url, text) {
    var u = safeUrl(url);
    return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + "</a>" : esc(text);
  }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } }
  function statusClass(s) { return "st-" + String(s).replace(/[()]/g, "").replace(/\s+/g, "-"); }
  function pill(s) { return '<span class="pill ' + statusClass(s) + '">' + esc(s) + "</span>"; }
  function rank(s) { var i = STATUS_ORDER.indexOf(s); return i < 0 ? 0 : i; }
  function best(rows) { return rows.reduce(function (acc, r) { return rank(r.status) < rank(acc) ? r.status : acc; }, rows[0].status); }
  function worst(rows) { return rows.reduce(function (acc, r) { return rank(r.status) > rank(acc) ? r.status : acc; }, rows[0].status); }
  function tierOf(s) { var st = state.data.statusById[s]; return st ? st.tier : "none"; }
  function tierLabel(t) { var x = state.data.tierById[t]; return x ? x.label : t; }
  function tierChip(t) { return '<span class="tierchip tier-' + esc(t) + '">' + esc(tierLabel(t)) + "</span>"; }
  function countBy(rows, f) { var c = {}; rows.forEach(function (r) { var k = f(r); c[k] = (c[k] || 0) + 1; }); return c; }

  function fetchJSON(path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(path + " → HTTP " + r.status); return r.json(); });
  }
  function init() {
    Promise.all([
      fetchJSON("../data/web2/pqc-web2.json"),
      fetchJSON("../data/web2/changelog.json").catch(function () { return { entries: [] }; }),
      fetchJSON("../data/web2/tls-probes.json").catch(function () { return null; }),
      fetchJSON("../data/web2/latest-update.json").catch(function () { return null; })
    ]).then(function (res) {
      state.data = res[0]; state.changelog = res[1]; state.probes = res[2]; state.latest = res[3];
      index(); renderAll();
    }).catch(function (err) {
      var el = $("#load-error"); el.hidden = false;
      el.textContent = "Could not load data (" + err.message + "). If you opened this file directly, serve the folder over HTTP (e.g. python3 -m http.server).";
      $("#last-updated").textContent = "";
    });
  }
  function index() {
    var d = state.data;
    d.companyById = {}; d.layerById = {}; d.algoById = {}; d.segById = {}; d.statusById = {}; d.tierById = {};
    d.companies.forEach(function (c) { d.companyById[c.id] = c; });
    d.layers.forEach(function (l, i) { l.order = i; d.layerById[l.id] = l; });
    d.algorithms.forEach(function (a) { d.algoById[a.id] = a; });
    d.segments.forEach(function (s, i) { s.order = i; d.segById[s.id] = s; });
    d.statuses.forEach(function (s) { d.statusById[s.id] = s; });
    d.tiers.forEach(function (t) { d.tierById[t.id] = t; });
    d.rows.forEach(function (r) { r.tier = tierOf(r.status); });
    d.probeBy = {};
    if (state.probes) state.probes.results.forEach(function (p) { (d.probeBy[p.company] = d.probeBy[p.company] || []).push(p); });
  }

  var ICONS = {
    pulse: '<path d="M3 12h4l2-6 4 12 2-6h6" />',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
    route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
    atom: '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(120 12 12)"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M8 7h7"/>'
  };
  function icon(name, size) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
  }


  /* Latest Update banner: rendered by assets/common.js */
  function renderLatest() { PQC.renderLatest($("#latest-update"), state.latest); }

  function renderAll() {
    var d = state.data;
    $("#last-updated").innerHTML = "Data updated <strong>" + esc(d.meta.last_updated) + "</strong>";
    $("#hero-scope").textContent = d.companies.length + " companies · " + d.segments.length + " segments · " + d.rows.length + " components";
    $$("[data-icon]").forEach(function (el) { el.innerHTML = icon(el.dataset.icon, 20); });
    renderLatest();
    renderSummary(); renderSegChips(); renderCompanyCards(); renderTiers(); renderLegend(); renderHeatmap();
    renderTimeline(); setupFilters(); renderTable(); renderTabs(); renderProbes(); renderAlgorithms(); renderChangelog(); renderMethodology();
    setupChrome(); applyHash();
    window.addEventListener("hashchange", applyHash);
  }

  /* ---------- Chrome: theme, nav, reveal, tooltip, counters ---------- */
  function setupChrome() {
    // theme toggle + topbar shadow live in assets/common.js
    var reduce = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) || /[?&]static\b/.test(location.search);
    var reveals = $$(".reveal");
    if ("IntersectionObserver" in window && !reduce) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px", threshold: 0.04 });
      reveals.forEach(function (el) { io.observe(el); });
    } else { reveals.forEach(function (el) { el.classList.add("in"); }); }
    var links = $$("#nav a");
    var secs = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
    if ("IntersectionObserver" in window) {
      var vis = {};
      var so = new IntersectionObserver(function (es) {
        es.forEach(function (e) { vis[e.target.id] = e.isIntersecting ? e.intersectionRatio : 0; });
        var best = null, bv = 0;
        Object.keys(vis).forEach(function (k) { if (vis[k] > bv) { bv = vis[k]; best = k; } });
        links.forEach(function (a) { a.classList.toggle("active", a.getAttribute("href") === "#" + best); });
      }, { rootMargin: "-70px 0px -45% 0px", threshold: [0, 0.1, 0.3, 0.6] });
      secs.forEach(function (s) { if (s) so.observe(s); });
    }
    $$("[data-count]").forEach(function (el) {
      var target = parseFloat(el.dataset.count), t0 = null, dur = 1100;
      if (reduce) { el.textContent = target; return; }
      function step(ts) { if (t0 === null) t0 = ts; var k = Math.min((ts - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(target * e); if (k < 1) requestAnimationFrame(step); }
      requestAnimationFrame(step);
    });
    var arc = $("#meter-arc");
    if (arc) requestAnimationFrame(function () { requestAnimationFrame(function () { arc.style.strokeDashoffset = arc.dataset.final; }); });
    var tip = $("#tip");
    function place(e) {
      var x = e.clientX + 14, y = e.clientY + 16, w = tip.offsetWidth, h = tip.offsetHeight;
      if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
      if (y + h > window.innerHeight - 8) y = e.clientY - h - 14;
      tip.style.left = Math.max(8, x) + "px"; tip.style.top = Math.max(8, y) + "px";
    }
    document.addEventListener("mouseover", function (e) { var t = e.target.closest("[data-tip]"); if (!t) return; tip.textContent = t.getAttribute("data-tip"); tip.hidden = false; place(e); });
    document.addEventListener("mousemove", function (e) { if (!tip.hidden) place(e); });
    document.addEventListener("mouseout", function (e) { if (e.target.closest("[data-tip]")) tip.hidden = true; });
  }

  function statusBar(rows) {
    var counts = countBy(rows, function (r) { return r.status; });
    var order = STATUS_ORDER.filter(function (s) { return counts[s]; });
    return {
      bar: order.map(function (s) { return '<span class="' + statusClass(s) + '" style="flex:' + counts[s] + '" data-tip="' + esc(s + ": " + counts[s]) + '"></span>'; }).join(""),
      legend: order.map(function (s) { return esc(s) + " " + counts[s]; }).join(" · ")
    };
  }
  function probeSummary(cid) {
    var ps = state.data.probeBy[cid] || [];
    if (!ps.length) return null;
    var ok = ps.filter(function (p) { return p.pq_supported; }).length;
    return { ok: ok, n: ps.length };
  }

  /* ---------- Summary / hero ---------- */
  function renderSummary() {
    var d = state.data, rows = d.rows;
    var shor = rows.filter(function (r) { return r.vulnerability === "shor"; });
    var shippedShor = shor.filter(function (r) { return r.tier === "shipped"; }).length;
    var pct = Math.round(100 * shippedShor / Math.max(shor.length, 1));
    var tiers = countBy(shor, function (r) { return r.tier; });
    var C = 2 * Math.PI * 80;
    var mix = TIER_ORDER.filter(function (t) { return tiers[t]; }).map(function (t) {
      return '<span class="tier-' + t + '" style="flex:' + tiers[t] + ';background:var(--tc)" data-tip="' + esc(tierLabel(t) + ": " + tiers[t] + " Shor-exposed components") + '"></span>';
    }).join("");
    var mixLegend = TIER_ORDER.filter(function (t) { return tiers[t]; }).map(function (t) { return '<span class="tier-' + t + '"><i style="background:var(--tc)"></i>' + esc(tierLabel(t)) + " " + tiers[t] + "</span>"; }).join("");
    $("#hero-meter").innerHTML =
      '<div class="meter"><svg viewBox="0 0 200 200" role="img" aria-label="' + pct + ' percent of Shor-exposed components have post-quantum protection shipped in production">' +
      '<defs><linearGradient id="mgrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>' +
      '<circle class="track" cx="100" cy="100" r="80" fill="none" stroke-width="14"/>' +
      '<circle id="meter-arc" class="arc" cx="100" cy="100" r="80" fill="none" stroke-width="14" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" data-final="' + (C * (1 - pct / 100)).toFixed(1) + '" style="filter:drop-shadow(0 0 8px rgba(52,211,153,.45))"/></svg>' +
      '<div class="center"><div class="pct"><span data-count="' + pct + '">0</span><small>%</small></div><div class="cap">PQ shipped</div></div></div>' +
      '<div class="meter-label">Production post-quantum coverage</div>' +
      '<div class="meter-sub">' + shippedShor + " of " + shor.length + " tracked Shor-exposed components have PQ protection live for real users (default on or partially deployed).</div>" +
      '<div class="mixbar" aria-hidden="true">' + mix + '</div><div class="mixlegend">' + mixLegend + "</div>";

    var kexRows = shor.filter(function (r) { return r.layer === "kex"; });
    var kexShipped = kexRows.filter(function (r) { return r.tier === "shipped"; }).length;
    var certRows = shor.filter(function (r) { return r.layer === "certs"; });
    var certShipped = certRows.filter(function (r) { return r.tier === "shipped"; }).length;
    var allP = state.probes ? state.probes.results : [];
    var pOk = allP.filter(function (p) { return p.pq_supported; }).length;
    var noPlan = shor.filter(function (r) { return r.tier === "none"; }).length;
    var stats = [
      ["blue", d.companies.length, " / " + d.segments.length + " segs", "Companies tracked"],
      ["green", kexShipped, " / " + kexRows.length, "Key-exchange components with PQ shipped (harvest-now risk)"],
      ["red", certShipped, " / " + certRows.length, "Signature / PKI components with PQ shipped (public WebPKI: none yet)"],
      ["violet", tiers.available || 0, "", "Exposed components PQ-capable but opt-in or preview"],
      ["amber", tiers.announced || 0, "", "Exposed components only announced or in research"],
      ["red", noPlan, "", "Exposed components with no public plan or unverifiable"],
      ["green", pOk, " / " + allP.length, "Public endpoints accepting X25519MLKEM768 in the live probe"]
    ];
    $("#summary-cards").innerHTML = stats.map(function (c) {
      return '<div class="stat ' + c[0] + '"><div class="num"><span data-count="' + c[1] + '">0</span><small>' + esc(c[2]) + '</small></div><div class="lbl">' + esc(c[3]) + "</div></div>";
    }).join("");
    $("#context").innerHTML = (d.meta.context || []).map(function (c) { return "<div><strong>" + esc(c.date) + "</strong>" + esc(c.text) + " " + link(c.url, "Source") + "</div>"; }).join("");
  }

  /* ---------- Company cards ---------- */
  function renderSegChips() {
    var d = state.data;
    var html = '<button type="button" data-seg="" aria-pressed="true">All (' + d.companies.length + ")</button>" + d.segments.map(function (s) {
      var n = d.companies.filter(function (c) { return c.segment === s.id; }).length;
      return '<button type="button" data-seg="' + esc(s.id) + '" aria-pressed="false">' + esc(s.name) + " (" + n + ")</button>";
    }).join("");
    $("#seg-chips").innerHTML = html;
    $("#seg-chips").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.seg = b.dataset.seg;
      $$("#seg-chips button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      renderCompanyCards();
    });
  }
  function renderCompanyCards() {
    var d = state.data;
    var list = d.companies.filter(function (c) { return !state.seg || c.segment === state.seg; });
    $("#company-grid").innerHTML = list.map(function (c) {
      var rs = d.rows.filter(function (r) { return r.company === c.id; });
      var exposed = rs.filter(function (r) { return r.vulnerability === "shor"; });
      var shipped = exposed.filter(function (r) { return r.tier === "shipped"; }).length;
      var avail = exposed.filter(function (r) { return r.tier === "available"; }).length;
      var sb = statusBar(rs), pr = probeSummary(c.id);
      var pctShip = Math.round(100 * shipped / Math.max(exposed.length, 1));
      return '<a class="ccard" href="#company=' + esc(c.id) + '">' +
        '<div class="ccard-top"><h3>' + esc(c.name) + '</h3></div><div class="seg">' + esc(d.segById[c.segment].name) + "</div>" +
        '<div class="cons">' + esc(c.roadmap && c.roadmap !== "-" ? c.roadmap : "No dated company-wide target published") + "</div>" +
        '<div class="kpis"><div><b>' + shipped + '</b>PQ shipped</div><div><b>' + avail + '</b>opt-in / preview</div><div><b>' + exposed.length + "</b>exposed</div></div>" +
        '<div><div class="exposure" data-tip="' + pctShip + '% of exposed components have PQ shipped"><span style="width:' + pctShip + '%;background:linear-gradient(90deg,#22d3ee,#34d399)"></span></div></div>' +
        '<div><div class="bar" aria-hidden="true">' + sb.bar + '</div><div class="bar-legend">' + sb.legend + "</div></div>" +
        (pr ? '<div class="probe-badge">Live probe: <span class="' + (pr.ok ? "probe-ok" : "probe-no") + '">' + pr.ok + "/" + pr.n + "</span> endpoints accept hybrid ML-KEM</div>" : "") +
        '<span class="go">View lifecycle ' + icon("route", 14) + "</span></a>";
    }).join("");
  }

  /* ---------- Matrix ---------- */
  function renderTiers() {
    var d = state.data, c = countBy(d.rows, function (r) { return r.tier; });
    $("#tierrow").innerHTML = d.tiers.map(function (t) {
      var sts = d.statuses.filter(function (s) { return s.tier === t.id; }).map(function (s) { return s.id; }).join(", ");
      return '<div class="tier-' + esc(t.id) + '"><b>' + esc(t.label) + " · " + (c[t.id] || 0) + "</b>" + esc(t.description) + '<div class="small" style="margin-top:4px">' + esc(sts) + "</div></div>";
    }).join("");
  }
  function renderLegend() {
    $("#legend").innerHTML = STATUS_ORDER.map(function (s) { return '<span><i class="swatch ' + statusClass(s) + '"></i>' + esc(s) + "</span>"; }).join("") +
      '<span><i class="swatch" style="background:var(--panel2)"></i>Not tracked</span>';
  }
  function renderHeatmap() {
    var d = state.data;
    var head = '<thead><tr><th scope="col">Company</th>' + d.layers.map(function (l) { return '<th scope="col" data-tip="' + esc(l.description) + '">' + esc(l.name) + "</th>"; }).join("") + "</tr></thead>";
    var body = "<tbody>" + d.segments.map(function (sg) {
      var cs = d.companies.filter(function (c) { return c.segment === sg.id; });
      if (!cs.length) return "";
      return '<tr class="seg-row"><th colspan="' + (d.layers.length + 1) + '">' + esc(sg.name) + "</th></tr>" + cs.map(function (c) {
        return '<tr><th scope="row"><a href="#company=' + esc(c.id) + '">' + esc(c.name) + "</a></th>" + d.layers.map(function (l) {
          var rs = d.rows.filter(function (r) { return r.company === c.id && r.layer === l.id; });
          if (!rs.length) return '<td class="na" data-tip="Nothing tracked for this layer yet">–</td>';
          var b = best(rs), w = worst(rs);
          var tip = c.name + " · " + l.name + "\n" + rs.map(function (r) { return "• " + r.component + " — " + r.status + (r.solution && r.solution !== "-" ? "\n   " + r.solution : ""); }).join("\n") + "\n(click to filter table)";
          return '<td class="' + statusClass(b) + '"><button type="button" data-company="' + esc(c.id) + '" data-layer="' + esc(l.id) + '" data-tip="' + esc(tip) + '" aria-label="' + esc(c.name + ", " + l.name + ": best " + b + (w !== b ? ", lowest " + w : "")) + '">' + esc(b) + (w !== b ? '<small>lowest: ' + esc(w) + "</small>" : (rs.length > 1 ? " <small>(" + rs.length + ")</small>" : "")) + "</button></td>";
        }).join("") + "</tr>";
      }).join("");
    }).join("") + "</tbody>";
    var t = $("#heatmap"); t.innerHTML = head + body;
    t.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-company]"); if (!b) return;
      $("#f-seg").value = ""; $("#f-company").value = b.dataset.company; $("#f-layer").value = b.dataset.layer; $("#f-status").value = ""; $("#f-tier").value = ""; $("#f-q").value = "";
      $$("#heatmap td.cell-sel").forEach(function (x) { x.classList.remove("cell-sel"); });
      b.parentNode.classList.add("cell-sel");
      renderTable(); $("#details").scrollIntoView({ behavior: "smooth" });
    });
  }

  /* ---------- Standards timeline ---------- */
  function renderTimeline() {
    var d = state.data, today = d.meta.last_updated;
    var kinds = [["", "All"], ["published", "Published"], ["statement", "Statements"], ["deadline", "Deadlines"]];
    $("#tl-filter").innerHTML = kinds.map(function (k) { return '<button type="button" data-k="' + k[0] + '" aria-pressed="' + (k[0] === state.tl) + '">' + k[1] + "</button>"; }).join("");
    function draw() {
      var list = d.standards.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).filter(function (s) { return !state.tl || s.kind === state.tl; });
      $("#timeline").innerHTML = list.map(function (s) {
        var future = s.date > today;
        return '<li class="k-' + esc(s.kind) + (future ? " future" : "") + '"><div class="when">' + esc(s.date) + "<small>" + esc(s.body) + (future ? " · upcoming" : "") + "</small></div><div><h4>" + esc(s.title) + "</h4><p>" + PQC.rich(s.text) + (s.unconfirmed ? PQC.unconfirmed(s.unconfirmed_reason) : "") + " " + link(s.url, "Source") + (s.extra_sources || []).map(function (u) { return " " + link(u, host(u)); }).join("") + "</p></div></li>";
      }).join("");
    }
    draw();
    $("#tl-filter").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.tl = b.dataset.k; $$("#tl-filter button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); draw();
    });
  }

  /* ---------- Detail table ---------- */
  function algoList(ids) {
    return (ids || []).map(function (id) { var a = state.data.algoById[id]; return a ? '<a href="#algo-' + esc(id) + '" class="mono small">' + esc(a.name) + "</a>" : esc(id); }).join(", ");
  }
  function sourceLinks(r) { return (r.sources || []).map(function (u, i) { return link(u, "[" + (i + 1) + "] " + host(u)); }).join(" "); }
  function setupFilters() {
    var d = state.data;
    function fill(sel, items) { var el = $(sel); items.forEach(function (it) { var o = document.createElement("option"); o.value = it[0]; o.textContent = it[1]; el.appendChild(o); }); }
    fill("#f-seg", d.segments.map(function (s) { return [s.id, s.name]; }));
    fill("#f-company", d.companies.map(function (c) { return [c.id, c.name]; }));
    fill("#f-layer", d.layers.map(function (l) { return [l.id, l.name]; }));
    fill("#f-tier", d.tiers.map(function (t) { return [t.id, t.label]; }));
    fill("#f-status", STATUS_ORDER.map(function (s) { return [s, s]; }));
    ["#f-seg", "#f-company", "#f-layer", "#f-tier", "#f-status"].forEach(function (s) { $(s).addEventListener("change", renderTable); });
    $("#f-q").addEventListener("input", renderTable);
    $("#f-reset").addEventListener("click", function () { $("#filters").reset(); $$("#heatmap td.cell-sel").forEach(function (x) { x.classList.remove("cell-sel"); }); renderTable(); });
    $$("#detail-table th[data-sort]").forEach(function (th) {
      th.style.cursor = "pointer"; th.tabIndex = 0;
      function go() { var k = th.dataset.sort; state.sortDir = state.sortKey === k ? -state.sortDir : 1; state.sortKey = k; renderTable(); }
      th.addEventListener("click", go); th.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  }
  function renderTable() {
    var d = state.data;
    var seg = $("#f-seg").value, co = $("#f-company").value, la = $("#f-layer").value, ti = $("#f-tier").value, st = $("#f-status").value, q = $("#f-q").value.trim().toLowerCase();
    var rows = d.rows.filter(function (r) {
      var c = d.companyById[r.company];
      if (seg && c.segment !== seg) return false;
      if (co && r.company !== co) return false;
      if (la && r.layer !== la) return false;
      if (ti && r.tier !== ti) return false;
      if (st && r.status !== st) return false;
      if (q) {
        var hay = [c.name, r.component, r.proposed, r.solution, r.notes, r.status, d.layerById[r.layer].name].concat(r.vulnerable.map(function (a) { return d.algoById[a] ? d.algoById[a].name : a; }), r.pq_algorithms.map(function (a) { return d.algoById[a] ? d.algoById[a].name : a; })).join(" ").toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var k = state.sortKey;
    rows.sort(function (a, b) {
      var va, vb;
      if (!k) { va = d.segById[d.companyById[a.company].segment].order * 1000 + d.companies.indexOf(d.companyById[a.company]) * 20 + d.layerById[a.layer].order; vb = d.segById[d.companyById[b.company].segment].order * 1000 + d.companies.indexOf(d.companyById[b.company]) * 20 + d.layerById[b.layer].order; return va - vb; }
      if (k === "status") { va = rank(a.status); vb = rank(b.status); }
      else if (k === "layer") { va = d.layerById[a.layer].order; vb = d.layerById[b.layer].order; }
      else if (k === "company") { va = d.companyById[a.company].name; vb = d.companyById[b.company].name; }
      else { va = a[k]; vb = b[k]; }
      return (va < vb ? -1 : va > vb ? 1 : 0) * state.sortDir;
    });
    $("#row-count").textContent = rows.length + " of " + d.rows.length + " components";
    $("#detail-table tbody").innerHTML = rows.map(function (r) {
      var c = d.companyById[r.company];
      return '<tr><td data-label="Company"><a href="#company=' + esc(c.id) + '">' + esc(c.name) + '</a></td><td data-label="Layer">' + esc(d.layerById[r.layer].name) +
        '</td><td data-label="Component">' + esc(r.component) + (r.notes ? '<div class="muted small">' + PQC.rich(r.notes) + "</div>" : "") +
        '</td><td data-label="Vulnerable" class="vuln vuln-' + esc(r.vulnerability) + '">' + esc(VULN_LABEL[r.vulnerability] || r.vulnerability) + '<div class="small" style="font-weight:400">' + algoList(r.vulnerable) + "</div>" +
        '</td><td data-label="Proposed">' + esc(r.proposed) + '</td><td data-label="Shipped / confirmed">' + esc(r.solution) + (r.pq_algorithms.length ? '<div class="small">' + algoList(r.pq_algorithms) + "</div>" : "") +
        '</td><td data-label="Status">' + pill(r.status) + (r.unconfirmed ? PQC.unconfirmed(r.unconfirmed_reason) : "") + '<div style="margin-top:4px">' + tierChip(r.tier) + '</div><div class="muted small mono">checked ' + esc(r.last_checked) + "</div>" +
        '</td><td data-label="Sources" class="src">' + sourceLinks(r) + "</td></tr>";
    }).join("") || '<tr><td colspan="8" class="muted">No components match these filters.</td></tr>';
  }

  /* ---------- Company drill-down ---------- */
  function renderTabs() {
    var d = state.data;
    $("#company-tabs").innerHTML = d.companies.map(function (c) { return '<button type="button" role="tab" data-company="' + esc(c.id) + '" aria-selected="false">' + esc(c.name) + "</button>"; }).join("");
    $("#company-tabs").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { history.replaceState(null, "", "#company=" + b.dataset.company); showCompany(b.dataset.company, false); } });
    showCompany(d.companies[0].id, false);
  }
  function showCompany(id, scroll) {
    var d = state.data, c = d.companyById[id]; if (!c) return;
    state.active = id;
    $$("#company-tabs button").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.company === id)); });
    var rows = d.rows.filter(function (r) { return r.company === id; }), sb = statusBar(rows);
    var probes = d.probeBy[id] || [];
    var html = '<div class="chain-head"><div><h3>' + esc(c.name) + "</h3><p>" + PQC.rich(c.summary) + "</p>" +
      '<h3>Key announcements</h3><ul class="plist">' + (c.headline || []).map(function (p) { return "<li>" + link(p.url, p.label) + (p.status ? ' <span class="muted small">(' + esc(p.status) + ")</span>" : "") + "</li>"; }).join("") + "</ul></div>" +
      '<div class="box kv"><div><b>Segment</b><br>' + esc(d.segById[c.segment].name) + "</div>" +
      "<div><b>Stated target</b><br>" + esc(c.roadmap || "-") + "</div>" +
      "<div><b>Live TLS probe</b><br>" + (probes.length ? probes.map(function (p) { return '<span class="mono small">' + esc(p.host) + '</span> <span class="' + (p.pq_supported ? "probe-ok" : "probe-no") + '">' + (p.pq_supported ? "hybrid ML-KEM ✓" : "classical only") + "</span>"; }).join("<br>") : '<span class="muted">Client software, not probed</span>') + "</div>" +
      "<div><b>Last checked</b><br>" + esc(c.last_checked) + "</div>" +
      '<div class="bar" aria-hidden="true">' + sb.bar + '</div><div class="bar-legend">' + sb.legend + "</div></div></div>" +
      "<h3>Crypto lifecycle</h3>" +
      '<div class="table-scroll"><table class="data stack"><thead><tr><th>Layer</th><th>Component</th><th>Vulnerable</th><th>Proposed</th><th>Shipped / confirmed</th><th>Status</th><th>Sources</th></tr></thead><tbody>' +
      d.layers.map(function (l) {
        var rs = rows.filter(function (r) { return r.layer === l.id; });
        if (!rs.length) return "";
        return rs.map(function (r) {
          return '<tr><td data-label="Layer">' + esc(l.name) + '</td><td data-label="Component">' + esc(r.component) + (r.notes ? '<div class="muted small">' + PQC.rich(r.notes) + "</div>" : "") +
            '</td><td data-label="Vulnerable" class="vuln vuln-' + esc(r.vulnerability) + '">' + esc(VULN_LABEL[r.vulnerability]) + '<div class="small" style="font-weight:400">' + algoList(r.vulnerable) + "</div>" +
            '</td><td data-label="Proposed">' + esc(r.proposed) + '</td><td data-label="Shipped / confirmed">' + esc(r.solution) +
            '</td><td data-label="Status">' + pill(r.status) + (r.unconfirmed ? PQC.unconfirmed(r.unconfirmed_reason) : "") + '<div style="margin-top:4px">' + tierChip(r.tier) + '</div></td><td data-label="Sources" class="src">' + sourceLinks(r) + "</td></tr>";
        }).join("");
      }).join("") + "</tbody></table></div>" +
      '<p class="muted small">Layers not listed have no tracked component for this company yet. That is a coverage gap, not a sign of safety.</p>';
    $("#company-detail").innerHTML = html;
    if (scroll) $("#companies").scrollIntoView({ behavior: "smooth" });
  }
  function applyHash() {
    var m = /^#company=([\w-]+)$/.exec(location.hash);
    if (m && state.data.companyById[m[1]]) showCompany(m[1], true);
  }

  /* ---------- Live probe ---------- */
  function renderProbes() {
    var d = state.data, p = state.probes;
    if (!p) { $("#probe-sub").textContent = "Probe data not available."; return; }
    $("#probe-sub").innerHTML = "Can each company's public endpoints complete a TLS 1.3 handshake using <em>only</em> hybrid ML-KEM? Probed " + esc(p.probed_at) + " with " + esc(p.tool) + ". Results describe the public edge (often a CDN), not a company's whole stack.";
    var res = p.results.slice().sort(function (a, b) { return (a.pq_supported === b.pq_supported) ? (a.company < b.company ? -1 : 1) : (a.pq_supported ? 1 : -1); });
    $("#probe-table tbody").innerHTML = res.map(function (r) {
      var c = d.companyById[r.company];
      return '<tr><td data-label="Company">' + esc(c ? c.name : r.company) + '</td><td data-label="Host" class="mono small">' + esc(r.host) +
        '</td><td data-label="X25519MLKEM768 only"><span class="' + (r.pq_supported ? "probe-ok" : "probe-no") + '">' + (r.pq_supported ? "Accepted" : "Refused") + "</span>" +
        '</td><td data-label="Default pick" class="mono small">' + esc(r.negotiated_when_offered_with_classical || "no TLS 1.3 handshake") +
        '</td><td data-label="Note" class="muted small">' + esc(r.error || "") + "</td></tr>";
    }).join("");
  }

  /* ---------- Algorithms ---------- */
  function renderAlgorithms() {
    var d = state.data;
    var groups = [["shor", "Broken by Shor's algorithm (public-key cryptography)"], ["grover", "Weakened by Grover's algorithm (symmetric & hashes)"], ["pq", "Post-quantum replacements and designs"]];
    $("#algo-groups").innerHTML = groups.map(function (g) {
      var list = d.algorithms.filter(function (a) { return a.impact === g[0]; });
      return "<h3>" + esc(g[1]) + ' <span class="muted small">(' + list.length + ")</span></h3>" +
        '<div class="table-scroll"><table class="algo-table"><thead><tr><th>Algorithm</th><th>Where it is used</th><th>Replacement</th><th>Tracked components</th><th>Sources</th></tr></thead><tbody>' +
        list.map(function (a) {
          var n = d.rows.filter(function (r) { return r.vulnerable.indexOf(a.id) >= 0 || r.pq_algorithms.indexOf(a.id) >= 0; }).length;
          return '<tr id="algo-' + esc(a.id) + '"><td><strong class="vuln vuln-' + esc(a.impact) + '">' + esc(a.name) + '</strong><div class="muted small">' + esc(a.family) + "</div></td><td>" + esc(a.used_by) + "</td><td>" + esc(a.replacements) + "</td><td>" + n + '</td><td class="src">' + (a.sources || []).map(function (u, i) { return link(u, "[" + (i + 1) + "] " + host(u)); }).join(" ") + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }).join("");
  }

  /* ---------- Changelog ---------- */
  function renderChangelog() {
    var d = state.data, entries = (state.changelog.entries || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    $("#changelog-list").innerHTML = entries.map(function (e) {
      var cname = e.company === "all" ? "All" : (d.companyById[e.company] ? d.companyById[e.company].name : e.company);
      return '<li><span class="date">' + esc(e.date) + '</span><span class="tag">' + esc(cname) + '</span><span class="tag">' + esc(e.type) + "</span>" + PQC.rich(e.summary) + (e.unconfirmed ? PQC.unconfirmed() : "") + (e.url ? " " + link(e.url, "Source") : "") + "</li>";
    }).join("") || '<li class="muted">No entries yet.</li>';
  }

  /* ---------- Methodology ---------- */
  function renderMethodology() {
    var d = state.data, m = d.meta, all = {};
    function add(u) { if (safeUrl(u)) all[u] = true; }
    d.rows.forEach(function (r) { (r.sources || []).forEach(add); });
    d.algorithms.forEach(function (a) { (a.sources || []).forEach(add); });
    d.companies.forEach(function (c) { (c.headline || []).forEach(function (p) { add(p.url); }); });
    d.standards.forEach(function (s) { add(s.url); });
    (m.context || []).forEach(function (c) { add(c.url); });
    var urls = Object.keys(all).sort(function (a, b) { return host(a) < host(b) ? -1 : host(a) > host(b) ? 1 : a < b ? -1 : 1; });
    $("#methodology-body").innerHTML =
      "<h3>Company selection</h3><p>" + esc(m.selection) + "</p>" +
      "<h3>Crypto layers</h3><ul>" + d.layers.map(function (l) { return "<li><strong>" + esc(l.name) + ":</strong> " + esc(l.description) + "</li>"; }).join("") + "</ul>" +
      "<h3>Deployment tiers and statuses</h3><ul>" + d.statuses.map(function (s) { return "<li>" + pill(s.id) + " " + tierChip(s.tier) + " " + esc(s.description) + "</li>"; }).join("") + "</ul>" +
      "<h3>Rules</h3><ul>" +
      "<li>“Shipped, default on”, “available, opt-in” and “announced” are kept strictly apart: a GA feature that customers must switch on is <em>Available (opt-in)</em>, never <em>Default on</em>.</li>" +
      "<li>Every row links to sources; primary sources (vendor docs, release notes, official blogs, specs) are preferred. Third-party analyses are cited only where no primary source exists and are flagged in notes.</li>" +
      "<li>Where evidence is unclear the cell says <em>Unknown</em> with a note, never a guess.</li>" +
      "<li>The live TLS probe is evidence for public edges only; many company websites sit behind CDNs (Akamai, Cloudflare, Fastly), so a passing probe can reflect the CDN rather than the company's own stack.</li>" +
      "<li>The matrix colours each company × layer cell by its most advanced component and names the least-ready one when they differ. Empty cells mean “not tracked yet”.</li>" +
      "<li>Claims that rest only on secondary reports (news coverage of a post, a third-party tracker) carry an <span class=\"unconf\">Unconfirmed</span> marker until a primary source (spec, PR, official blog, advisory) confirms them.</li>" +
      "<li>Each row carries a <code>last_checked</code> date; the dataset is re-scanned daily and changes are logged in the changelog.</li></ul>" +
      "<h3>All sources (" + urls.length + ")</h3><ol class=\"sources-list\">" + urls.map(function (u) { return "<li>" + link(u, u) + "</li>"; }).join("") + "</ol>";
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
