#!/usr/bin/env python3
"""Check that every status is backed by evidence and that no row has gone stale (standard library only).

  python3 tools/verify_sources.py                 # report; exit 1 on missing sources / unflagged secondary-only rows
  python3 tools/verify_sources.py --fail-stale    # also exit 1 for rows whose last_checked is older than 7 days
  python3 tools/verify_sources.py --max-age 3     # change the staleness threshold (days)
  python3 tools/verify_sources.py --today 2026-12-09   # override "today" (SGT) for testing

Errors:
  - a row, chain/company, standard or algorithm with no valid https source URL
  - a row whose sources are ALL on the secondary list (tools/common.py SECONDARY_DOMAINS) and that is not flagged
    "unconfirmed": true with an "unconfirmed_reason"
  - a row flagged unconfirmed although it cites a primary source (the flag is out of date; remove it)
Warnings (errors with --fail-stale): last_checked older than the threshold.
"""
import datetime, sys
from common import *

def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default

max_age = int(arg("--max-age", 7))
now = datetime.date.fromisoformat(arg("--today")) if arg("--today") else today()
fail_stale = "--fail-stale" in sys.argv
errors, stale, notes = [], [], []

for sec in ("web3", "web2"):
    d = load(sec, "data")
    key = entity_key(sec)
    ents = d["chains"] if sec == "web3" else d["companies"]
    name = {e["id"]: e["name"] for e in ents}
    total = unconf = 0
    for r in d["rows"]:
        total += 1
        tag = f"{sec}:{r['id']}"
        srcs = [u for u in row_source_urls(r) if is_url(u)]
        if not r.get("sources") or not [u for u in r["sources"] if is_url(u)]:
            errors.append(f"{tag} ({name.get(r[key])}, {r['status']}): no source URL")
            continue
        primary = [u for u in srcs if not is_secondary(u)]
        if not primary and not r.get("unconfirmed"):
            errors.append(f"{tag} ({name.get(r[key])}, {r['status']}): only secondary sources ({', '.join(sorted({domain(u) for u in srcs}))}); add a primary source or set unconfirmed")
        if primary and r.get("unconfirmed") and len(str(r.get("unconfirmed_reason") or "")) < 20:
            errors.append(f"{tag}: flagged unconfirmed although it cites a primary source ({primary[0]}); unconfirmed_reason must explain which claim the primary source does not cover, or remove the flag")
        if r.get("unconfirmed"):
            unconf += 1
            notes.append(f"{tag} ({name.get(r[key])}, {r['status']}): UNCONFIRMED: {r.get('unconfirmed_reason')}")
        if is_date(r.get("last_checked")):
            age = (now - datetime.date.fromisoformat(r["last_checked"])).days
            if age > max_age: stale.append(f"{tag} ({name.get(r[key])}): last_checked {r['last_checked']} ({age} days ago)")
    for e in ents:
        if is_date(e.get("last_checked")) and (now - datetime.date.fromisoformat(e["last_checked"])).days > max_age:
            stale.append(f"{sec}:{e['id']} (entity): last_checked {e['last_checked']}")
    for a in d["algorithms"]:
        if not [u for u in a.get("sources", []) if is_url(u)]: errors.append(f"{sec}:algorithm {a['id']}: no source URL")
    for s in d.get("standards", []):
        if not is_url(s.get("url")): errors.append(f"{sec}:standard {s.get('title')}: no source URL")
        elif is_secondary(s["url"]) and not s.get("unconfirmed"): errors.append(f"{sec}:standard {s.get('title')}: secondary source only ({domain(s['url'])}); set unconfirmed or use a primary source")
    print(f"{sec}: {total} rows checked, {unconf} flagged unconfirmed")

print(f"\nUnconfirmed claims ({len(notes)}):")
for n in notes: print("  -", n)
print(f"\nStale rows, last_checked more than {max_age} days before {now} ({len(stale)}):")
for s in stale: print("  -", s)
print(f"\nMissing or unsupported sources ({len(errors)}):")
for e in errors: print("  ERROR", e)
bad = bool(errors) or (fail_stale and bool(stale))
print("\nFAIL" if bad else "\nOK")
sys.exit(1 if bad else 0)
