# Post-Quantum Readiness Tracker

A static site, published at `pqc.bnbchain.org`, that tracks BNB Chain's post-quantum roadmap and how the wider technology stack is preparing for quantum computers. It has four sections that share one design (the bnbchain.org theme) and one repository:

- **BNBChain Roadmap** (`/`): the BEP-713 phases for BSC with the live status of each phase and item (the Hooke hard fork and BEP-736 first), each linked to its BEP, pull request, GitHub release or docs page. A countdown follows the next milestone, and key pull requests show their live GitHub state.

- **Web3** (`/web3/`): major blockchains, mapped across a transaction's life (key generation, signing, hashing, P2P, mempool, block production, consensus, finality, state commitments, bridges). For each step it shows whether Shor's algorithm breaks the primitive or Grover's weakens it, what has been proposed, and whether anything is confirmed on mainnet.
- **Web2** (`/web2/`): major technology companies, mapped across the web2 cryptographic lifecycle (key exchange, certificates, code signing, data at rest, KMS/HSM, VPN, end-to-end encryption, hardware roots of trust), with a live TLS probe and a standards and deadlines timeline.
- **Tools** (`/tools/`): a hub page linking three calculators ported from the *BSC and NewL1 Post-Quantum Technical Roadmap*, each on its own page: the block gas and capacity calculator (`/tools/gas-capacity/`), the TX signature aggregation crossover (`/tools/tx-aggregation/`) and the validator vote aggregation crossover (`/tools/vote-aggregation/`).

Each section has its own "Latest Update" banner, drill-down views, search and filters, and a changelog. The roadmap page (`/`) also links to both trackers with their headline statistics.

Claims backed only by secondary reports (news, trackers, social posts known only through a news article) carry a visible **Unconfirmed** marker. Every row links its sources and a `last_checked` date.

## Structure

```text
index.html                 BNBChain Roadmap (landing page)
web3/index.html            Web3 tracker
web2/index.html            Web2 tracker
tools/index.html           Tools hub (links to the three calculators)
tools/gas-capacity/        Block gas and capacity calculator
tools/tx-aggregation/      TX signature aggregation crossover
tools/vote-aggregation/    Validator vote aggregation crossover
assets/                    shared design system and scripts
  styles.css               base styles, header tabs, Unconfirmed marker, status colour ramp
  bnbchain.css             bnbchain.org theme (colours, Space Grotesk, header, buttons, cards), loaded last on every page
  roadmap.css, roadmap.js  BNBChain Roadmap page: badges, countdown, phase bars, live GitHub PR states
  tools.css, tools.js      Tools hub and calculator pages (formulas and presets unchanged from the roadmap document)
  web2.css                 Web2-only additions
  landing.css              landing page only
  common.js                shared helpers: theme toggle (persisted), Latest Update banner, Unconfirmed marker
  web3.js, web2.js         the two apps
  landing.js               headline stats for the Web3/Web2 cards on the roadmap page
data/
  web3/                    pqc-status.json, changelog.json, latest-update.json, snapshots/
  web2/                    pqc-web2.json, changelog.json, latest-update.json, tls-probes.json
tools/
  validate.py              schemas, references, dates, statuses, banners; --links checks every URL
  verify_sources.py        rows without sources, stale rows (>7 days), Unconfirmed claims
  probe_tls.py             TLS probe for the Web2 section (needs OpenSSL >= 3.5)
  common.py                shared constants and helpers for the tools
UPDATE_GUIDE.md            how to update both sections, banner rules, accuracy checks
.nojekyll                  makes GitHub Pages serve the files as-is
```

The site is plain HTML, CSS and JavaScript with no build step and no trackers. External requests: Google Fonts (Space Grotesk, JetBrains Mono, with a system-font fallback) and, on the roadmap page only, the public GitHub API for live pull-request states (the page keeps its static text if that fails). All paths are relative, so it works from any base path, including `https://bnb-chain.github.io/pqc-tracker/`.

## Updating the BNBChain Roadmap page

The roadmap page is static HTML in `index.html`; it does not read `data/web3/`. When a milestone moves (for example when the Hooke mainnet time is announced, a BEP is merged or a client is released), edit the matching item, its badge class (`s-merged`, `s-live`, `s-testnet`, `s-demo`, `s-draft`, `s-research`, `s-none`) and the "Statuses checked" date, and check that every new link returns 200. The testnet countdown switches Phase 0 to "Live on testnet" automatically after the activation timestamp in `assets/roadmap.js`.

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly from disk does not work because browsers block `fetch` of local files. Add `?static` to a page URL to switch off the scroll-reveal animations (useful for screenshots).

## Validate

```sh
python3 tools/validate.py            # schemas, references, dates, statuses, banners
python3 tools/validate.py --links    # also checks every URL
python3 tools/verify_sources.py      # source coverage, stale rows, Unconfirmed claims
```

Link policy: 404, 410 and DNS failures are errors; 401/403/429/503, timeouts and TLS errors are warnings (usually bot protection).

## Publish on GitHub Pages

Settings → Pages → Build and deployment → *Deploy from a branch* → branch `main`, folder `/ (root)`. The site then appears at `https://bnb-chain.github.io/pqc-tracker/`.

## Contribute

1. Fork the repository and create a branch (for example `data/2026-12-10`).
2. Edit the JSON under `data/web3/` or `data/web2/` as described in [UPDATE_GUIDE.md](UPDATE_GUIDE.md); never invent numbers, dates or statuses, and cite a source for every change.
3. Run `python3 tools/validate.py --links` and `python3 tools/verify_sources.py`; both must pass.
4. Open a pull request. Corrections to existing statements need a `correction` entry in the section's changelog with the proving source.

## Disclaimer

Informational only, not security or financial advice. Statuses summarise public sources as of each row's `last_checked` date; always follow the linked primary sources.
