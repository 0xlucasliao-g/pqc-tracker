# Update guide (Web3 and Web2 trackers)

Both trackers live in this one repository and render entirely from JSON, so an update is a JSON edit, a changelog entry, validation and a commit. There is no build step.

| Path | Purpose |
| --- | --- |
| `data/web3/pqc-status.json` | Web3 source of truth: chains, lifecycle stages, algorithm reference, one row per chain × component |
| `data/web3/changelog.json` | Web3 change log: `{date, chain, type, summary, url}` |
| `data/web3/latest-update.json` | Web3 "Latest Update" banner |
| `data/web3/snapshots/` | Raw evidence snapshots (e.g. the CoinGecko ranking used to choose chains) |
| `data/web2/pqc-web2.json` | Web2 source of truth: layers, statuses, segments, algorithms, companies, rows, standards timeline, `meta.context` |
| `data/web2/changelog.json` | Web2 change log: `{date, company, type, summary, url}` |
| `data/web2/latest-update.json` | Web2 "Latest Update" banner |
| `data/web2/tls-probes.json` | Output of `tools/probe_tls.py` (live hybrid ML-KEM handshake test of each company's `probe_hosts`) |
| `tools/validate.py` | Schemas, references, dates, statuses, banners and Unconfirmed fields for both sections; `--links` also checks every URL |
| `tools/verify_sources.py` | Lists rows with no source, rows not re-checked for more than 7 days and Unconfirmed claims; fails on missing or secondary-only sources |
| `tools/probe_tls.py` | TLS probe for the Web2 section; needs the OpenSSL >= 3.5 CLI |

**Changelogs are kept per section** (`data/web3/changelog.json`, `data/web2/changelog.json`) because the two use different keys (`chain` vs `company`) and are rendered by different pages. The landing page does not merge them.

## How changes reach `bnb-chain/pqc-tracker`

The update bot (GitHub account `0xlucasliao-g`) has **no push access** to `bnb-chain/pqc-tracker`. Every update therefore goes through a branch on the fork `0xlucasliao-g/pqc-tracker` and a pull request into `bnb-chain/pqc-tracker`; a maintainer reviews and merges it, and Pages redeploys from `main`.

```sh
git clone https://github.com/0xlucasliao-g/pqc-tracker.git   # once; the fork
cd pqc-tracker
git remote add upstream https://github.com/bnb-chain/pqc-tracker.git
git fetch upstream && git checkout -b data/2026-12-10 upstream/main
# ... edit, validate, commit ...
git push -u origin data/2026-12-10
gh pr create --repo bnb-chain/pqc-tracker --base main --head 0xlucasliao-g:data/2026-12-10
```

Never push to `main` of the upstream repository directly. Use one PR per daily update, titled like `data: 2026-12-10 daily scan (web3: solana SIMD-xxxx; web2: probe)`.

## Daily routine (Asia/Singapore dates, YYYY-MM-DD)

1. Sync the fork branch with `upstream/main` (see above).
2. **Web2 only, probe:** `python3 tools/probe_tls.py`, then `git diff data/web2/tls-probes.json`. A host flipping between Accepted and Refused is a changelog entry (`type: probe`); a probe alone supports at most *Partially deployed* for a public edge, never *Default on* for a whole product.
3. **Scan the sources** listed under each section for anything published since that file's `meta.last_updated`.
4. **Edit rows** that changed. Set that row's `last_checked` to today; also bump `last_checked` on rows you re-verified without change. Update the chain or company `summary`, `roadmap` and `headline*` if the headline story changed.
   - Web3 row fields: `status`, `proposals[]` (label, url, status exactly as the source states it), `partial_mitigations[]`, `confirmed_solution`, `notes`, `sources[]`.
   - Web2 row fields: `status`, `proposed`, `solution`, `pq_algorithms`, `notes`, `sources[]`. Add rows for newly documented components (id = `company-layer`, suffix `-2`, `-3` if needed). Add standards, statements and deadlines to `standards[]` (`kind`: published | statement | deadline | draft) and keep `meta.context` to the 4-6 most important recent events, newest first.
5. **Add changelog entries** to the section's `changelog.json`. Web3 `type`: `proposal`, `status-change`, `implementation`, `plan`, `statement`, `context`, `correction`, `initial`. Web2 `type`: `status-change`, `plan`, `implementation`, `statement`, `standard`, `probe`, `correction`, `initial`. `chain` / `company` is an id or `all`. Newest entries first.
6. Set `meta.last_updated` of each file you touched to today.
7. If something substantive changed, rewrite that section's `latest-update.json` (banner rules below). If nothing changed, leave the previous banner alone.
8. Run the **accuracy checks** below, then `python3 tools/validate.py` (must print `OK`) and `python3 tools/verify_sources.py` (must print `OK`).
9. Optional preview: `python3 -m http.server 8000` and open http://localhost:8000.
10. Commit, push the branch to the fork and open the PR.

## Latest Update banner (each section has its own)

Each section page shows a "Latest Update" banner rendered from `data/<section>/latest-update.json`:

```json
{"date":"2026-12-07","label":"7 Dec 2026","markdown":"..."}
```

- **Rewrite it only on a substantive change**, using today's Asia/Singapore date (`date` as YYYY-MM-DD, `label` like `7 Dec 2026`). If the scan found nothing new, leave the previous banner as-is and do not bump the date.
- Write `markdown` in this style:
  - a short intro line (validation result, last-checked, whether any status changed; for Web2 also the TLS probe result), then "Here's what was new:";
  - **one bold-labelled item per chain or company** (`**Bitcoin:** …`, `**Microsoft (Windows, Edge):** …`); an item with several points may use a bold heading and `- ` bullets;
  - plain full sentences;
  - **source links set inline on descriptive words** (`[bips PR #2398](https://…)`), never bare URLs;
  - supported markup only: `**bold**`, `[text](https://url)` links, `` `inline code` ``, `- ` bullet lists, paragraphs, and the `[unconfirmed]` tag described below.
- `tools/validate.py` checks the date format, that `label` matches `date`, that every link is `https`, and that there are no bare URLs.

## Accuracy checks (required before every commit)

Never invent numbers, dates or statuses; copy them from the source and state the time zone when a source gives UTC and the tracker shows SGT.

1. `python3 tools/validate.py --links` has no errors. 404, 410 and DNS failures are errors: fix or replace the link. 401, 403, 429, 503, timeouts and TLS errors are warnings (usually bot protection): open the link by hand, or `curl -A "Mozilla/5.0" -L <url>`, and keep it if the page exists.
2. `python3 tools/verify_sources.py` prints `OK`: no row without a source, no row whose sources are all secondary and not flagged Unconfirmed, and nothing older than 7 days. Re-check stale rows against their source and bump `last_checked`. Use `--fail-stale` to make stale rows fail the run.
3. For every row you touch, and for every `Confirmed solution`, `Default on`, `Complete`, `Live` or `Deployed` claim and every dated deadline, **re-read the cited source** and confirm the wording, version, date and scope (for example "FIPS and non-FIPS endpoints" must hold for every service listed). Check PR and EIP/BEP status against the actual file header or PR state, not the title: a merged BEP is still "Draft" if its header says so, and a draft PR is not "ready for review".
4. Any correction of an existing statement gets a changelog entry with `type: correction` and the source URL that proves the fix.
5. Claims that only secondary sources support are marked Unconfirmed (next section).

## Unconfirmed marker

A claim is **Unconfirmed** when only secondary sources report it: news and aggregator sites, trackers, social posts known only through a news article, or an article that does not contain the company's own statement. Secondary domains are listed in `SECONDARY_DOMAINS` in `tools/common.py`.

- **Whole row or standard:** set `"unconfirmed": true` and `"unconfirmed_reason": "<why, at least a sentence>"`. The UI shows a dashed amber UNCONFIRMED chip next to the status.
- **One sentence inside a row, chain summary or changelog summary:** put the literal tag `[unconfirmed]` before it. The UI renders the tag as the same chip. In a banner, use `[unconfirmed]` the same way.
- **Changelog entry:** set `"unconfirmed": true`.
- `verify_sources.py` fails when every source of a row is secondary and the row is not flagged, and when a flagged row that also cites a primary source has no explanatory `unconfirmed_reason`.
- Remove the flag as soon as a primary source (spec, PR, repository file, the company's own post or documentation) is added, and log it in the changelog.


## Web3 section: rules and sources

### Status rules (keep these strict)

| Status | Use when |
| --- | --- |
| Confirmed solution | A PQ replacement is **activated on mainnet at protocol level** for that component. Testnets, devnets, opt-in apps and third-party vaults do not count (list them under `partial_mitigations`). |
| Proposed | A concrete design is public: BIP / EIP / BEP / TIP / SIMD / XLS / ZIP, an implementation PR, or an official core-team plan that **names the scheme**. |
| In research | Roadmap item, research post, prototype or announced intent with no named scheme or spec. |
| No solution | Shor-exposed and no public proposal found. Use `[{"label": "No public proposal found", "url": null, "status": "-"}]`. |
| Unknown | The primitive or plan cannot be verified from public sources (e.g. closed-source node software). |
| Not required | Only Grover-weakened with adequate output (≥256-bit hashes) or no cryptography at that stage. Never use for Shor-broken rows. |

Never invent proposal numbers, statuses or dates. If a number is only "reserved" or a PR is unmerged, say so. Prefer primary sources (spec, PR, official blog) over news; when only a third-party tracker documents a fact, cite it and say so in `notes`.

### Where to look

**Standards and cross-industry context**
- NIST PQC project and news: https://csrc.nist.gov/projects/post-quantum-cryptography (FIPS 203/204/205 final; watch FIPS 206 FN-DSA and HQC drafts; NIST IR 8547 transition timeline)
- NIST pqc-forum: https://groups.google.com/a/list.nist.gov/g/pqc-forum
- CISA / NSA PQC guidance and statements; IACR ePrint (https://eprint.iacr.org) for new cryptanalysis (lattice attacks, quantum resource estimates); CIRG statements (https://cirg.org)

**Per chain**
| Chain | Sources |
| --- | --- |
| Bitcoin | bitcoin-dev mailing list (https://groups.google.com/g/bitcoindev), BIPs repo PRs/commits for BIP-360/361 and new PQ BIPs (https://github.com/bitcoin/bips), Delving Bitcoin (https://delvingbitcoin.org) |
| Ethereum | https://pq.ethereum.org, EIPs repo (search "post-quantum", EIP-8483/8530/8051/8052/8355), https://ethresear.ch, https://leanroadmap.org, ACD call notes (https://github.com/ethereum/pm) |
| BNB Chain | BEPs repo PRs (https://github.com/bnb-chain/BEPs/pulls): BEP-707/713/708/736/726 and new companion BEPs; BNB Chain blog |
| XRP Ledger | XRPL-Standards discussions (#295), rippled PRs (#8815), amendment voting status (https://xrpl.org/resources/known-amendments), XRPL Foundation pages |
| Solana | SIMD repo (https://github.com/solana-foundation/solana-improvement-documents), Anza blog (https://www.anza.xyz/blog), solana.com news, Firedancer, Blueshift (Winternitz vault) |
| TRON | TIPs issues (https://github.com/tronprotocol/tips, TIP-899), java-tron releases, Nile testnet chain parameters (`getAllowFnDsa512` / `getAllowMlDsa44`), mainnet proposals on Tronscan |
| Zcash | ZIPs (https://zips.z.cash: ZIP 2005, ZIP 2007), Zcash forum, Shielded Labs (Epoch), Zakura/Bonsai |
| Hyperliquid | Docs (https://hyperliquid.gitbook.io/hyperliquid-docs), HIPs, official announcement channels, GitHub org |
| Dogecoin | dogecoin/dogecoin PRs/issues, Dogecoin Foundation libdogecoin repo (PQ commitments draft) |
| Monero | Monero Research Lab issues and meeting logs (https://github.com/monero-project/research-lab, https://github.com/monero-project/meta/issues), FCMP++ fork status |
| Polygon PoS | Bor PRs (https://github.com/0xPolygon/bor, PR #2516), PIPs forum (https://forum.polygon.technology), Polygon blog; watch for the promised early-2027 PQ roadmap |
| Tempo | Tempo blog and docs (https://tempo.com/blog, https://tempo.com/developers/docs), network upgrades/changelog, Commonware |

Secondary trackers useful for spotting news (verify against primary sources before editing): https://cryptoquantum.info, https://qdaycountdown.com.

### Adding a chain or stage

- **Chain:** append to `chains[]` (id, name, symbol, rank, mcap_bn, inclusion, consensus, summary, headline_proposals, last_checked) and add one row per applicable stage. Re-check the top-10 ranking monthly from CoinGecko and save a snapshot in `data/web3/snapshots/`.
- **Algorithm:** append to `algorithms[]` with `impact` = `shor` | `grover` | `pq` and at least one source; reference it by `id` in rows.
- Stage ids are fixed (`keygen, signing, txhash, p2p, mempool, proposal, consensus, finality, state, bridges`); add new ones only with a matching UI review.


## Web2 section: rules and sources

### Status rules (keep these strict)

| Status | Tier | Use when |
| --- | --- | --- |
| Complete | Shipped | Fully migrated for that component, no meaningful classical fallback. Rare. |
| Default on | Shipped | Shipped and enabled by default for users/customers (classical fallback for non-PQ peers is fine). |
| Partially deployed | Shipped | Default on for some products/paths only, or observed live on public endpoints (probe) without a company statement covering the component. |
| Available (opt-in) | Available | GA but customers/admins must enable or configure it (e.g. Windows Schannel hybrid TLS, AWS ALB PQ policies, KMS PQ key types). |
| Testing | Available | Preview, beta, experiment, private-PKI-only, test trust stores. |
| Proposed | Announced | Public plan with a named scheme and/or a dated target, not usable yet. |
| In research | Announced | Roadmap mention or research with no named scheme or date. |
| No solution | No plan | Shor-exposed and no public plan found. |
| Unknown | No plan | Evidence insufficient; **a note is required** saying what is missing. |
| Not required | Shipped | Grover-only exposure with adequate parameters (AES-256, SHA-256+). Never for Shor-broken rows. |

- Never fabricate versions, dates or percentages; copy them from the source. If a claim is only in a third-party article, say so in `notes`.
- Default-on vs opt-in vs announced is the core distinction of this tracker; when unsure, pick the less-ready status and explain in `notes`.
- Public WebPKI: no root store accepts PQ X.509 yet; PQ authentication arrives via Merkle Tree Certificates (Chrome CQRS, Let's Encrypt, Cloudflare). Do not mark public TLS certificates as shipped until MTCs are trusted by default in a browser.

### Where to look

**Standards & government:** NIST PQC (https://csrc.nist.gov/projects/post-quantum-cryptography; FIPS 206 FN-DSA and the HQC draft are pending; NIST promised a revised, more aggressive deprecation timeline on 3 Dec 2026, see https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security), NIST IR 8547 (https://csrc.nist.gov/pubs/ir/8547/final), NSA PQC hub (https://www.nsa.gov/Cybersecurity/Post-Quantum-Cryptography-Resource-Hub/), CISA, EO 14412 follow-ups, EU PQC roadmap (https://digital-strategy.ec.europa.eu/en/library/coordinated-implementation-roadmap-transition-post-quantum-cryptography), UK NCSC (https://www.ncsc.gov.uk/guidance/pqc-migration-timelines), IETF datatracker (TLS, LAMPS, PLANTS, IPSECME, SSHM) and https://www.rfc-editor.org/subjects/ml-kem/, CA/B Forum ballots (https://cabforum.org/), CIRG (https://cirg.org).

| Segment | Sources |
| --- | --- |
| Browsers | Chrome security blog (https://blog.google/security/), Chrome Root Program CQRP (https://googlechrome.github.io/chromerootprogram/cqrp/), Mozilla blog + Firefox release notes, Microsoft PQC tech blog (https://techcommunity.microsoft.com/category/microsoft-security/blog/post-quantum-crypto-tech-blog), Apple root program posts (mtcs list: https://groups.google.com/a/chromium.org/g/mtcs), Cloudflare PQC support list (https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-support/) |
| Cloud | AWS PQ confidentiality table (https://aws.amazon.com/security/post-quantum-cryptography/aws-pq-readiness-confidentiality/), AWS Security Blog; Google Cloud blog + KMS release notes; Microsoft Security blog, Azure updates; Oracle Java/OpenJDK JEPs, OCI blog; IBM newsroom, Key Protect docs; Alibaba Cloud docs (ESA, KMS) |
| CDN | Cloudflare blog (https://blog.cloudflare.com/tag/post-quantum/), Akamai blog + techdocs, Fastly blog/docs |
| OS & devices | Apple Platform Security guide, Windows/Windows Server release notes, Android source/security bulletins, Samsung newsroom + semiconductor blog, OpenSSL/OpenSSH release notes, kernel.org |
| Messaging | signal.org/blog, security.apple.com, engineering.fb.com (WhatsApp), Zoom support/news |
| Identity & PKI | letsencrypt.org/blog, DigiCert/Sectigo docs, Okta security blog (https://sec.okta.com) |
| HSM | Thales data-protection updates, Entrust newsroom, Utimaco product pages, NIST CMVP/CAVP listings |
| Payments | Visa/Mastercard newsrooms and submissions, EMVCo, Stripe blog (watch the 31 Dec 2026 API/Dashboard commitment), Swift insights/release notes, PayPal developer/newsroom |
| Chips | Intel security pages, NXP and Infineon PQC pages and product notes |

Secondary trackers for spotting news (verify against primary sources before editing): https://pqc.tencent.com, https://www.postquantumsecurity.org, https://pkic.org/wg/pqc/pqccm/.

### Adding a company or layer

- **Company:** append to `companies[]` (`id, name, segment, summary, roadmap, headline[], probe_hosts[], last_checked`) and add at least one row. Keep the segment list in `segments[]`.
- **Layer ids are fixed** (`kex, certs, codesign, rest, hash, kms, vpn, e2ee, rot`); adding one needs a UI review.
- **Algorithm:** append to `algorithms[]` with `impact` = `shor` | `grover` | `pq` and a source; reference it by id in `vulnerable[]` (classical) or `pq_algorithms[]` (PQ).

