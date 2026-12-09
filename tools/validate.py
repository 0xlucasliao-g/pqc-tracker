#!/usr/bin/env python3
"""Validate both sections of the tracker (standard library only).

  python3 tools/validate.py            # schemas, references, dates, statuses, banners
  python3 tools/validate.py --links    # also request every source URL
  python3 tools/validate.py --section web3|web2   # only one section

Link policy (--links): 404/410, DNS failure and malformed URLs are ERRORS. 401/403/429/503, timeouts, TLS
errors and other 5xx are WARNINGS (usually bot protection or a flaky host; open them by hand).
URLs that point at this project's own repo/site are skipped until it is published.
Exit status is 1 when there is at least one error.
"""
import concurrent.futures as cf, datetime, json, re, socket, ssl, sys, urllib.error, urllib.request
from common import *

errors, warns = [], []
def err(sec, m): errors.append(f"[{sec}] {m}")
def warn(sec, m): warns.append(f"[{sec}] {m}")

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
def banner_label(d):
    dt = datetime.date.fromisoformat(d)
    return f"{dt.day} {MONTHS[dt.month - 1]} {dt.year}"


def check_banner(sec, latest):
    if latest is None:
        err(sec, "missing latest-update.json"); return
    if not is_date(latest.get("date")):
        err(sec, "latest-update: date must be YYYY-MM-DD"); return
    d = datetime.date.fromisoformat(latest["date"])
    if d > today(): err(sec, f"latest-update: date {d} is in the future")
    if latest.get("label") != banner_label(latest["date"]):
        err(sec, f"latest-update: label must be '{banner_label(latest['date'])}' (got {latest.get('label')!r})")
    md = latest.get("markdown")
    if not isinstance(md, str) or not md.strip():
        err(sec, "latest-update: markdown required"); return
    for m in re.finditer(r"\[([^\]]+)\]\(([^)]*)\)", md):
        if not re.match(r"^https://\S+$", m.group(2)): err(sec, f"latest-update: link must be https: {m.group(2)}")
        if re.match(r"^https?://", m.group(1).strip()): err(sec, f"latest-update: link text must be descriptive, not a URL: {m.group(1)}")
    stripped = re.sub(r"\[[^\]]*\]\([^)]*\)", "", md)
    stripped = re.sub(r"`[^`]*`", "", stripped)
    if re.search(r"https?://", stripped): err(sec, "latest-update: bare URL found; set the link inline on descriptive words")
    if md.count("**") % 2: err(sec, "latest-update: unbalanced ** bold markers")
    if not re.search(r"^\*\*[^*]+:\*\*", md, re.M): warn(sec, "latest-update: no bold-labelled item (**Name:**) found")


def check_changelog(sec, cl, entities):
    key = entity_key(sec)
    if not isinstance(cl.get("entries"), list): err(sec, "changelog: entries must be a list"); return
    for i, e in enumerate(cl["entries"]):
        tag = f"changelog[{i}]"
        if not is_date(e.get("date")): err(sec, f"{tag}: bad date {e.get('date')}")
        elif datetime.date.fromisoformat(e["date"]) > today(): err(sec, f"{tag}: date in the future")
        if e.get(key) != "all" and e.get(key) not in entities: err(sec, f"{tag}: unknown {key} {e.get(key)}")
        if not e.get("summary"): err(sec, f"{tag}: missing summary")
        if not e.get("type"): err(sec, f"{tag}: missing type")
        if e.get("url") is not None and not is_url(e["url"]): err(sec, f"{tag}: bad url {e.get('url')}")
        if e.get("type") == "correction" and not is_url(e.get("url")): err(sec, f"{tag}: a correction needs the source url")
        if "unconfirmed" in e and not isinstance(e["unconfirmed"], bool): err(sec, f"{tag}: unconfirmed must be a boolean")


def check_unconfirmed(sec, tag, r):
    u = r.get("unconfirmed")
    if u is not None and not isinstance(u, bool): err(sec, f"{tag}: unconfirmed must be a boolean")
    if u and not (isinstance(r.get("unconfirmed_reason"), str) and r["unconfirmed_reason"].strip()):
        err(sec, f"{tag}: unconfirmed rows need unconfirmed_reason (what is missing)")
    if r.get("unconfirmed_reason") and not u: err(sec, f"{tag}: unconfirmed_reason without unconfirmed: true")


def common_row_checks(sec, tag, r):
    if not r.get("sources"): err(sec, f"{tag}: no sources")
    if len(set(r.get("sources", []))) != len(r.get("sources", [])): warn(sec, f"{tag}: duplicate source URLs")
    for u in r.get("sources", []):
        if not is_url(u): err(sec, f"{tag}: bad source url {u}")
    for p in r.get("proposals", []) + r.get("partial_mitigations", []):
        if p.get("url") is not None and not is_url(p["url"]): err(sec, f"{tag}: bad proposal url {p.get('url')}")
    if not is_date(r.get("last_checked")): err(sec, f"{tag}: bad last_checked")
    elif datetime.date.fromisoformat(r["last_checked"]) > today(): err(sec, f"{tag}: last_checked in the future")
    check_unconfirmed(sec, tag, r)


def validate_web3():
    sec = "web3"
    d, cl, latest = load(sec, "data"), load(sec, "changelog"), load(sec, "latest", False)
    for k in ["meta", "stages", "statuses", "vulnerabilities", "algorithms", "chains", "rows"]:
        if k not in d: err(sec, f"missing top-level key: {k}"); return d
    if not is_date(d["meta"].get("last_updated")): err(sec, "meta.last_updated must be YYYY-MM-DD")
    stages = {s["id"] for s in d["stages"]}; statuses = {s["id"] for s in d["statuses"]}
    vulns = {v["id"] for v in d["vulnerabilities"]}; algos = {a["id"] for a in d["algorithms"]}; chains = {c["id"] for c in d["chains"]}
    if len(algos) != len(d["algorithms"]): err(sec, "duplicate algorithm id")
    if len(chains) != len(d["chains"]): err(sec, "duplicate chain id")
    for a in d["algorithms"]:
        if a.get("impact") not in ("shor", "grover", "pq"): err(sec, f"algorithm {a['id']}: bad impact")
        if not a.get("sources"): err(sec, f"algorithm {a['id']}: no sources")
    for c in d["chains"]:
        for f in ["id", "name", "summary", "consensus", "inclusion", "last_checked"]:
            if not c.get(f): err(sec, f"chain {c.get('id')}: missing {f}")
        if not is_date(c.get("last_checked")): err(sec, f"chain {c['id']}: bad last_checked")
        if not any(r.get("chain") == c["id"] for r in d["rows"]): err(sec, f"chain {c['id']}: no rows")
    ids = set()
    for i, r in enumerate(d["rows"]):
        tag = r.get("id", f"row#{i}")
        if tag in ids: err(sec, f"{tag}: duplicate row id")
        ids.add(tag)
        if r.get("chain") not in chains: err(sec, f"{tag}: unknown chain {r.get('chain')}")
        if r.get("stage") not in stages: err(sec, f"{tag}: unknown stage {r.get('stage')}")
        if r.get("status") not in statuses: err(sec, f"{tag}: unknown status {r.get('status')}")
        if r.get("vulnerability") not in vulns: err(sec, f"{tag}: unknown vulnerability {r.get('vulnerability')}")
        for a in r.get("algorithms", []):
            if a not in algos: err(sec, f"{tag}: unknown algorithm {a}")
        common_row_checks(sec, tag, r)
        if r.get("vulnerability") == "shor" and r.get("status") == "Not required": err(sec, f"{tag}: Shor-broken row cannot be 'Not required'")
        if r.get("status") == "Confirmed solution" and r.get("confirmed_solution", "None") == "None": err(sec, f"{tag}: Confirmed solution needs confirmed_solution text")
        if r.get("status") == "Proposed" and not any(p.get("url") for p in r.get("proposals", [])): err(sec, f"{tag}: Proposed needs at least one linked proposal")
        if r.get("status") == "No solution" and any(p.get("url") for p in r.get("proposals", [])): warn(sec, f"{tag}: 'No solution' but has linked proposals")
    check_changelog(sec, cl, chains)
    check_banner(sec, latest)
    if is_date(d["meta"].get("last_updated")):
        newest = max((r["last_checked"] for r in d["rows"] if is_date(r.get("last_checked"))), default=None)
        if newest and newest > d["meta"]["last_updated"]: warn(sec, f"meta.last_updated {d['meta']['last_updated']} is older than the newest last_checked {newest}")
    print(f"web3: {len(d['chains'])} chains, {len(d['rows'])} rows, {len(d['algorithms'])} algorithms, {len(cl.get('entries', []))} changelog entries, banner {latest.get('date') if latest else 'missing'}")
    return d, cl, latest


def validate_web2():
    sec = "web2"
    d, cl, latest, probes = load(sec, "data"), load(sec, "changelog"), load(sec, "latest", False), load(sec, "probes", False)
    for k in ["meta", "layers", "statuses", "tiers", "vulnerabilities", "segments", "algorithms", "companies", "rows", "standards"]:
        if k not in d: err(sec, f"missing top-level key: {k}"); return d
    if not is_date(d["meta"].get("last_updated")): err(sec, "meta.last_updated must be YYYY-MM-DD")
    layers = {x["id"] for x in d["layers"]}; tiers = {x["id"] for x in d["tiers"]}
    statuses = {x["id"]: x["tier"] for x in d["statuses"]}
    for s, t in statuses.items():
        if t not in tiers: err(sec, f"status {s}: unknown tier {t}")
    vulns = {x["id"] for x in d["vulnerabilities"]}; segs = {x["id"] for x in d["segments"]}
    algos = {a["id"]: a for a in d["algorithms"]}; comps = {c["id"]: c for c in d["companies"]}
    if len(algos) != len(d["algorithms"]): err(sec, "duplicate algorithm id")
    if len(comps) != len(d["companies"]): err(sec, "duplicate company id")
    for a in d["algorithms"]:
        if a.get("impact") not in ("shor", "grover", "pq"): err(sec, f"algorithm {a['id']}: bad impact")
        if not a.get("sources"): err(sec, f"algorithm {a['id']}: no sources")
    for c in d["companies"]:
        for f in ["id", "name", "segment", "summary", "last_checked"]:
            if not c.get(f): err(sec, f"company {c.get('id')}: missing {f}")
        if c.get("segment") not in segs: err(sec, f"company {c['id']}: unknown segment {c.get('segment')}")
        if not is_date(c.get("last_checked")): err(sec, f"company {c['id']}: bad last_checked")
        for h in c.get("headline", []):
            if h.get("url") is not None and not is_url(h["url"]): err(sec, f"company {c['id']}: bad headline url")
        if not any(r["company"] == c["id"] for r in d["rows"]): err(sec, f"company {c['id']}: no rows")
    ids = set()
    for i, r in enumerate(d["rows"]):
        tag = r.get("id", f"row#{i}")
        if tag in ids: err(sec, f"{tag}: duplicate row id")
        ids.add(tag)
        if r.get("company") not in comps: err(sec, f"{tag}: unknown company {r.get('company')}")
        if r.get("layer") not in layers: err(sec, f"{tag}: unknown layer {r.get('layer')}")
        if r.get("status") not in statuses: err(sec, f"{tag}: unknown status {r.get('status')}")
        if r.get("vulnerability") not in vulns: err(sec, f"{tag}: unknown vulnerability {r.get('vulnerability')}")
        for f in ["component", "proposed", "solution"]:
            if not isinstance(r.get(f), str) or not r.get(f): err(sec, f"{tag}: missing {f} (use '-' when none)")
        for a in r.get("vulnerable", []):
            if a not in algos: err(sec, f"{tag}: unknown algorithm {a}")
            elif algos[a]["impact"] == "pq": err(sec, f"{tag}: '{a}' is PQ, not a vulnerable primitive")
        for a in r.get("pq_algorithms", []):
            if a not in algos: err(sec, f"{tag}: unknown algorithm {a}")
            elif algos[a]["impact"] != "pq": err(sec, f"{tag}: '{a}' listed as PQ but is classical")
        common_row_checks(sec, tag, r)
        st, tier = r.get("status"), statuses.get(r.get("status"))
        if r.get("vulnerability") == "shor" and st == "Not required": err(sec, f"{tag}: Shor-broken row cannot be 'Not required'")
        if tier in ("shipped", "available") and st != "Not required" and r.get("solution") in ("-", "", None): err(sec, f"{tag}: {st} needs 'solution' text describing what shipped")
        if st in ("Default on", "Partially deployed", "Available (opt-in)", "Testing") and not r.get("pq_algorithms"): warn(sec, f"{tag}: {st} without pq_algorithms")
        if st == "Unknown" and not r.get("notes"): err(sec, f"{tag}: Unknown needs a note explaining what is missing")
    for s in d["standards"]:
        if not is_date(s.get("date")): err(sec, f"standard {s.get('title')}: bad date")
        if s.get("kind") not in ("published", "statement", "deadline", "draft"): err(sec, f"standard {s.get('title')}: bad kind")
        if not is_url(s.get("url")): err(sec, f"standard {s.get('title')}: bad url")
        check_unconfirmed(sec, f"standard {s.get('title')}", s)
    check_changelog(sec, cl, comps)
    if probes:
        if not re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$", str(probes.get("probed_at", ""))): err(sec, "tls-probes: probed_at must be YYYY-MM-DDTHH:MMZ")
        hosts = {(c["id"], h) for c in d["companies"] for h in c.get("probe_hosts", [])}
        for p in probes.get("results", []):
            if p.get("company") not in comps: err(sec, f"probe: unknown company {p.get('company')}")
            if (p.get("company"), p.get("host")) not in hosts: warn(sec, f"probe: {p.get('host')} is not a probe_host of {p.get('company')}")
    else:
        warn(sec, "data/web2/tls-probes.json missing (run tools/probe_tls.py)")
    check_banner(sec, latest)
    print(f"web2: {len(d['companies'])} companies, {len(d['rows'])} rows, {len(d['standards'])} standards, {len(cl.get('entries', []))} changelog entries, {len(probes['results']) if probes else 0} probes, banner {latest.get('date') if latest else 'missing'}")
    return d, cl, latest


def collect_urls(*objs):
    urls = set()
    for o in objs:
        for u in URL_RE.findall(json.dumps(o)):
            urls.add(u.rstrip(".,;:\\'\"").split("#")[0])
    return urls


def check_url(u):
    """Return (kind, detail): kind in ok | error | warn | skip."""
    if is_self(u): return "skip", "own repo/site, not published yet"
    req_headers = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) pqc-tracker-linkcheck", "Accept": "text/html,application/pdf,*/*"}
    last = None
    for attempt in (1, 2):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=req_headers), timeout=25) as r:
                return "ok", r.status
        except urllib.error.HTTPError as ex:
            if ex.code in (404, 410): return "error", f"HTTP {ex.code}"
            if ex.code in (401, 403, 429, 503): return "warn", f"HTTP {ex.code} (bot protection likely; open by hand)"
            last = ("warn", f"HTTP {ex.code}")
        except urllib.error.URLError as ex:
            reason = ex.reason
            if isinstance(reason, socket.gaierror): return "error", f"DNS failure ({reason})"
            if isinstance(reason, (ssl.SSLError, socket.timeout, TimeoutError)): last = ("warn", f"{type(reason).__name__}: {reason}")
            else: last = ("warn", f"{reason}")
        except (socket.timeout, TimeoutError):
            last = ("warn", "timeout")
        except Exception as ex:
            last = ("warn", f"{type(ex).__name__}: {ex}")
    return last


def link_check(sec_data):
    urls = sorted(collect_urls(*sec_data))
    counts = {"ok": 0, "error": 0, "warn": 0, "skip": 0}
    with cf.ThreadPoolExecutor(12) as ex:
        for u, (kind, detail) in zip(urls, ex.map(check_url, urls)):
            counts[kind] += 1
            if kind == "error": err("links", f"{detail}: {u}")
            elif kind == "warn": warn("links", f"{detail}: {u}")
            elif kind == "skip": warn("links", f"skipped ({detail}): {u}")
    print(f"links: checked {len(urls)} unique URLs: {counts['ok']} ok, {counts['error']} errors (404/410/DNS), {counts['warn']} warnings, {counts['skip']} skipped")


def main():
    only = sys.argv[sys.argv.index("--section") + 1] if "--section" in sys.argv else None
    results = {}
    if only in (None, "web3"): results["web3"] = validate_web3()
    if only in (None, "web2"): results["web2"] = validate_web2()
    if "--links" in sys.argv:
        objs = []
        for r in results.values():
            if isinstance(r, tuple): objs.extend([x for x in r if x is not None])
        link_check(objs)
    for w in warns: print("WARN ", w)
    for e in errors: print("ERROR", e)
    print("OK" if not errors else f"{len(errors)} error(s)")
    sys.exit(1 if errors else 0)

if __name__ == "__main__":
    main()
