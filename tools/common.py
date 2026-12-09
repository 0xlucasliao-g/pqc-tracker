"""Shared helpers for tools/validate.py and tools/verify_sources.py (standard library only)."""
import datetime, json, os, re, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SGT = datetime.timezone(datetime.timedelta(hours=8))

FILES = {
    "web3": {"data": "data/web3/pqc-status.json", "changelog": "data/web3/changelog.json", "latest": "data/web3/latest-update.json"},
    "web2": {"data": "data/web2/pqc-web2.json", "changelog": "data/web2/changelog.json", "latest": "data/web2/latest-update.json",
             "probes": "data/web2/tls-probes.json"},
}

# URLs pointing at this project itself cannot be link-checked until the site/repo is published.
SELF_PREFIXES = ("https://github.com/bnb-chain/pqc-tracker", "https://bnb-chain.github.io/pqc-tracker")

# Outlets that report on someone else's statement or action instead of being the statement itself.
# A claim whose sources are all on this list must carry "unconfirmed": true (see UPDATE_GUIDE.md).
SECONDARY_DOMAINS = {
    "blockbeaconchain.com", "coindesk.com", "cointelegraph.com", "cryptoquantum.info", "decrypt.co", "eff.org",
    "finextra.com", "leanroadmap.org", "news.bitcoin.com", "onchainbeat.com", "phoronix.com", "qdaycountdown.com",
    "securityweek.com", "theblock.co", "tweakers.net", "xmrdaily.com", "zec.guide", "theregister.com",
    "bleepingcomputer.com", "techcrunch.com", "arstechnica.com", "reuters.com", "bloomberg.com", "cryptoslate.com",
    "thedefiant.io", "pqc.tencent.com", "postquantumsecurity.org",
}

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
URL_RE = re.compile(r'https?://[^"\s)\]]+')


def today():
    return datetime.datetime.now(SGT).date()


def is_date(s):
    if not isinstance(s, str) or not DATE_RE.match(s):
        return False
    try:
        datetime.date.fromisoformat(s)
        return True
    except ValueError:
        return False


def is_url(u):
    return isinstance(u, str) and re.match(r"^https?://\S+$", u) is not None


def domain(u):
    return urllib.parse.urlparse(u).netloc.lower().removeprefix("www.")


def is_secondary(u):
    d = domain(u)
    return any(d == s or d.endswith("." + s) for s in SECONDARY_DOMAINS)


def is_self(u):
    return u.startswith(SELF_PREFIXES)


def load(section, key, required=True):
    path = os.path.join(ROOT, FILES[section][key])
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        if required:
            raise
        return None


def row_source_urls(row):
    """Every URL a row cites (sources plus linked proposals / partial mitigations)."""
    urls = list(row.get("sources", []))
    for p in row.get("proposals", []) + row.get("partial_mitigations", []):
        if p.get("url"):
            urls.append(p["url"])
    return urls


def entity_key(section):
    return "chain" if section == "web3" else "company"
