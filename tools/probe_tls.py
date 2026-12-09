#!/usr/bin/env python3
"""Live TLS 1.3 post-quantum key-exchange probe (no dependencies beyond OpenSSL >= 3.5 CLI).

For every host listed under companies[].probe_hosts in data/web2/pqc-web2.json, offer ONLY the
hybrid group X25519MLKEM768. A completed handshake proves the endpoint supports it. A second
handshake offering the classical X25519 as well records which group the server actually picks
by default (it may still choose classical first when a client also offers X25519).

Usage: python3 tools/probe_tls.py            # writes data/web2/tls-probes.json
       python3 tools/probe_tls.py --dry-run  # print only
Results describe the public edge (often a CDN), not a company's whole stack.
"""
import json, re, subprocess, sys, datetime, concurrent.futures as cf
ROOT = __file__.rsplit("/tools/", 1)[0]
PQ = "X25519MLKEM768"

def handshake(host, groups):
    try:
        p = subprocess.run(["openssl", "s_client", "-connect", f"{host}:443", "-servername", host,
                            "-tls1_3", "-groups", groups, "-brief"], input=b"", capture_output=True, timeout=15)
        out = (p.stdout + p.stderr).decode("utf-8", "replace")
    except subprocess.TimeoutExpired:
        return None, "timeout"
    m = re.search(r"(?:Negotiated TLS1\.3 group|Server Temp Key|Peer Temp Key):\s*([^\n]+)", out)
    if m:
        v = m.group(1).strip()
        return (v.split(",")[1].strip() if v.startswith("ECDH,") else v.split(",")[0].strip()), None
    if re.search(r"Protocol version:\s*TLSv1\.3", out):
        return "unknown", None
    err = re.search(r"(alert[^\n]*|errno=\d+|Connection refused|Name or service not known|handshake failure)", out)
    return None, (err.group(1) if err else "handshake failed")

def probe(company, host):
    g_only, e_only = handshake(host, PQ)
    g_def, e_def = handshake(host, f"{PQ}:X25519:P-256")
    return {"company": company, "host": host, "pq_supported": g_only == PQ,
            "negotiated_when_offered_with_classical": g_def, "error": e_only if g_only != PQ else None}

def main():
    d = json.load(open(f"{ROOT}/data/web2/pqc-web2.json"))
    ver = subprocess.run(["openssl", "version"], capture_output=True, text=True).stdout.strip()
    jobs = [(c["id"], h) for c in d["companies"] for h in c.get("probe_hosts", [])]
    with cf.ThreadPoolExecutor(8) as ex:
        res = list(ex.map(lambda j: probe(*j), jobs))
    out = {"probed_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
           "tool": f"tools/probe_tls.py ({ver})",
           "method": "Handshake offering only X25519MLKEM768 (support test) plus one offering X25519MLKEM768:X25519:P-256 (default pick).",
           "results": res}
    for r in res:
        print(f"{r['company']:12} {r['host']:38} pq={r['pq_supported']!s:5} default={r['negotiated_when_offered_with_classical']} {r['error'] or ''}")
    if "--dry-run" not in sys.argv:
        json.dump(out, open(f"{ROOT}/data/web2/tls-probes.json", "w"), indent=1)
        print("wrote data/web2/tls-probes.json")

if __name__ == "__main__":
    main()
