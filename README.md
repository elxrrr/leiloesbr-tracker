<p align="center">
  <img src="docs/app-icon.svg" width="96" height="96" alt="LeilõesBR Radar App Icon" />
</p>

<h1 align="center">LeilõesBR Radar</h1>

<p align="center">
  24/7 keyword search radar, new-lot delta monitor, price-drop tracker, and multi-account favorites workspace for <strong>LeilõesBR</strong> powered by <strong>Cloudflare Workers + D1 + Cron Triggers + Zero Trust Access</strong> with <strong>zero ongoing cost</strong>.
</p>

---

## Why This Exists

Manually re-searching auction catalogs every day takes time and misses newly listed lots or price drops. **LeilõesBR Radar** automates that workflow completely in the cloud:

1. **Runs 24/7 with your laptop off** — A Cloudflare Cron Trigger (`*/15 * * * *`) checks due saved searches in staggered batches using a streaming `HTMLRewriter` parser and writes only new items or price changes to D1.
2. **Built for households** — Each allowlisted user in Cloudflare Access gets an isolated workspace (own saved searches, groups, new arrivals, favorites, hidden items, and notes) and can switch to browse another member's page anytime without overwriting their lists.
3. **Zero Trust at the edge** — Cloudflare Access locks every UI and API route before requests even hit your Worker, paired with strict daily quota caps so usage stays comfortably inside Cloudflare's Free Tier.

---

## Features

- **Saved Keyword Searches & Exclude Filters** — Track keywords across Ongoing (`busca_andamento.asp`) or Post-Auction (`buscapos.asp`) catalogs with custom display names, color tags, Brazilian state filter (`UF`), min/max price (`R$`), and instant retroactive pruning when you add exclude words (e.g. `sucata, replica`).
- **Collapsible Groups & Drag-and-Drop** — Organize searches into expandable sidebar tree groups (`+ Group`), drag searches directly into groups or un-group zones, or view deduplicated lot feeds across an entire group.
- **Multi-Account Support** — Automatically derives isolated workspaces from `ALLOWED_EMAILS`. View another household member's page in safe **read-only mode** where ❤️ saves interesting lots directly to **your own** Favorites, **⊕ Copy to My Searches** clones a search to your page, or unlock editing temporarily when collaborating.
- **Price Drops & Urgent Lots** — Automatically detects price reductions (`↓`), highlights auctions ending within **48 hours**, and adds filterable **Price Drops** and **Max R$** controls plus green/red **Max Bid** budget pills on cards.
- **One-Click Hide & Fast Keyboard Triage** — Tuck unwanted lots away into **Hidden / Archived** with an Undo toast, browse details with high-resolution (`img_g`) previews, and triage lots quickly using `←` / `→` (`k` / `j`), `f` (favorite), `h` (hide & advance), `o` (open lot), and `/`.
- **Favorites, Calendar & CSV Export** — Save lots permanently (even if the parent search is deleted), attach personal notes & target max bids, download `.ics` calendar reminders, or export your Favorites to UTF-8 CSV.
- **OS-Adaptive Native Look & Feel + PWA** — Automatically adapts to **macOS / iOS** (Apple colors + Liquid Glass translucency), **Windows 11** (Fluent 2 / Mica), and **Android** (Material 3 / Material You), with Light/Dark toggle, Grid/List view, optional in-app passcode, and standalone PWA install support.

---

## Zero-Cost Cloudflare Free Tier & Guardrails

This app is designed to run for **\$0/month** on Cloudflare's permanent Free plans:

| Service | Free Tier Limit | Built-In App Protection |
| --- | --- | --- |
| **Workers Free** | 100,000 requests/day **hard cap** (shared across account) | `MAX_DAILY_API_REQUESTS = 6,000/day`, `READ_BURST_LIMIT = 60/min`, `WRITE_BURST_LIMIT = 30/min`, `REFRESH_BURST_LIMIT = 15/min`, `15s` per-search cooldown, `16 KB` max JSON body |
| **D1 Free** | 5M rows read/day, 100k rows written/day, 5 GB storage (hard caps reset at `00:00 UTC`) | Persisted `daily_quota` hard cutoffs: `MAX_DAILY_D1_WRITES = 55,000`, `MAX_DAILY_D1_READS = 2,500,000`, `MAX_DAILY_SCRAPES = 180`, `MAX_DAILY_WRITE_OPS = 800`, staggered Cron (`LIMIT 3` searches / 15m tick), `50` searches, `40` groups, `6,000` items, `200` logs (oldest ended non-favorite/non-hidden lots auto-prune when full) |
| **Zero Trust Free** | Up to 50 users permanently free | Locked strictly to your allowlisted emails (`ALLOWED_EMAILS`) |

If any daily quota or burst rate limit triggers, the Worker returns HTTP `429` (`Retry-After`) before mutating D1, `/api/usage` reports live counters, and **Settings** displays today's UTC usage against each cap.

---

## Quick Start

### 1. Clone & Review Configuration

```bash
git clone <your-repo-url> leiloesbr-tracker
cd leiloesbr-tracker
```

> Configure your real `ALLOWED_EMAILS`, D1 `database_id`, and any optional in-app passcode privately in your Cloudflare Worker dashboard or a gitignored `worker/wrangler.jsonc` — never commit personal emails or IDs.

### 2. Create D1 Database & Deploy Worker

```bash
cd worker
npx wrangler d1 create leiloesbr-tracker-db
# Put the returned database_id into your gitignored worker/wrangler.jsonc
npx wrangler d1 execute leiloesbr-tracker-db --remote --file=schema.sql
npx wrangler deploy
```

Set Worker variables in `worker/wrangler.jsonc` (or Cloudflare Dashboard -> Worker Settings -> Variables and Secrets):
- `ALLOWED_EMAILS`: comma-separated login emails (e.g. `you@example.com,partner@example.com`)
- `REQUIRE_ACCESS`: `"true"`

### 3. Lock Down with Cloudflare Zero Trust Access

1. In **Cloudflare Zero Trust -> Access -> Applications**, create a **Self-hosted** application covering your Worker domain (`*.workers.dev`).
2. Add an **Allow** policy matching the exact emails listed in `ALLOWED_EMAILS` (e.g. via One-Time PIN or Google/Apple login).
3. Disable preview URLs (`previews_enabled: false`) in Worker Settings so the app is reachable only on your Access-protected route.

### 4. Install as a Desktop / Mobile App (PWA)

1. Open `https://<your-worker>.workers.dev` in Chrome (Windows/macOS/Android) or Safari (iOS/macOS) and sign in with Cloudflare Access.
2. Install as a standalone app (`Install` icon in Chrome's address bar or **Add to Home Screen** on mobile).
3. Optionally customize your nickname (`My Display Name`) and OS style override inside **⚙ Settings**.

### 5. Run Local Checks

```bash
# Offline JS syntax (all Worker modules + inline UI script) & feature marker checks
python3 -m unittest tests/test_local_checks.py -v

# Optional: end-to-end tests against a local/dev deployment without Access enabled
LEILOESBR_BASE_URL=http://127.0.0.1:8787 python3 -m unittest tests/test_live_and_units.py -v
```

---

## Project Layout

- [`worker/schema.sql`](worker/schema.sql) — D1 SQLite schema (`saved_searches`, `items`, `user_items`, `search_items`, `settings`, `sync_logs`, `daily_quota`).
- [`worker/cloudflare.config.ts`](worker/cloudflare.config.ts) — Cloudflare Workers & D1 configuration template.
- [`worker/src/index.js`](worker/src/index.js) — Multi-account HTTP API, Cloudflare Access validation, optional passcode lock, rate/quota guards, and Cron entrypoint.
- [`worker/src/scraper.js`](worker/src/scraper.js) — Streaming `HTMLRewriter` scraper, BRL price parser, BRT (`UTC-3`) date parser, and exclusion filtering (`busca_andamento.asp` & `buscapos.asp` only).
- [`worker/src/db.js`](worker/src/db.js) — Account-scoped D1 queries, minimal-write delta sync, price-drop tracking, and staggered Cron scheduler.
- [`worker/src/ui.js`](worker/src/ui.js) — Self-contained OS-adaptive web UI, SVG favicon, and Web App Manifest.
- [`docs/app-icon.svg`](docs/app-icon.svg) — App icon used in README & PWA manifest.
- [`tests/test_local_checks.py`](tests/test_local_checks.py) — Offline JS syntax, schema, and feature marker unit checks.
- [`tests/test_live_and_units.py`](tests/test_live_and_units.py) — End-to-end verification suite (`LEILOESBR_BASE_URL`).
