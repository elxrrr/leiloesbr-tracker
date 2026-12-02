# LeilõesBR Radar

A 24/7 keyword search tracker, new-lot delta monitor, and favorites manager for **LeilõesBR** (`https://www.leiloesbr.com.br`), built on **Cloudflare Workers + Cloudflare D1 + Cron Triggers** so it runs entirely on Cloudflare's Free Tier even when your laptop is offline.

Live URL: `https://<your-worker>.workers.dev`

## Key Features

- **Saved Keyword Searches**: Save unlimited searches with custom names, color tags, Brazilian state filter (`UF`), min/max price (`R$`), exclude words (e.g. `sucata, replica`), and Ongoing vs Post-Auction (`Pós-Pregão`) mode.
- **Automatic Delta Tracking (24/7)**: A Cloudflare Cron Trigger (`*/15 * * * *`) checks due searches automatically every N hours (configurable: 1h, 2h, 4h, 6h, 12h, 24h, or manual-only) with staggered execution (max 3 searches per 15-minute tick) to stay inside Cloudflare Free Tier CPU limits.
- **New Arrivals & Seen State**: New matching lots appear under **New Arrivals** and inside each saved search's **New** tab, with one-click **Mark All Seen** or per-item seen toggling. Price changes show green/amber delta pills (`↓` / `↑`).
- **Favorites & Bid Prep**: Star/heart any lot to keep it in **Favorites** (persisted even if you delete a search), add personal notes, track your target max bid (`R$`), export an `.ics` auction calendar reminder, and preview higher-resolution (`img_g`) photos in a lightbox modal.
- **Desktop-First Chrome UI + PWA**: Built for Windows PC + Google Chrome with Light/Dark theme toggle, Grid/List view toggle, instant search/filter bar, keyboard shortcuts (`/`, `n`, `r`, `Esc`), and an optional app passcode lock.

## Install as a Windows Chrome App (PWA)

1. Open `https://<your-worker>.workers.dev` in **Google Chrome** on Windows.
2. Click the **Install** icon on the right side of Chrome's address bar (or `⋮` menu -> **Cast, save, and share** -> **Install page as app...**).
3. Pin it to your Windows Taskbar or Desktop for a native-feeling standalone window.

## Cloudflare Free Tier Architecture & Hard Limits

Both remaining Workers on this account (`leiloesbr-tracker` + `order-tracker`) share Cloudflare's Free Tier (`100,000` Worker requests/day, `100,000` D1 rows written/day, `5,000,000` D1 rows read/day, `5 GB` total storage). With `account-tracker` removed, `leiloesbr-tracker` enforces updated persistent daily budgets in D1 (`daily_quota`) so Cron + manual traffic stay comfortably inside the 2-app envelope:

| Guard | Hard Limit (`leiloesbr-tracker`) | Notes |
| --- | --- | --- |
| **D1 Rows Written / day** | `55,000` | Combined 2-app ceiling `80,000` / `100,000` (`25K` order + `55K` leiloesbr) |
| **D1 Rows Read / day** | `2,500,000` | Combined 2-app ceiling `3,700,000` / `5,000,000` (`1.2M` order + `2.5M` leiloesbr) |
| **Worker API Requests / day** | `6,000` | Hard HTTP `429` cutoff until `00:00 UTC` |
| **Scrapes / day (Cron + manual)** | `180` | Automatic Cron (max 3 searches per 15m tick) pauses cleanly when full |
| **Interactive Write Ops / day** | `800` | Search edits, favorites, hide/restore, seen toggles |
| **Stored Data Caps** | `50` searches, `40` groups, `6,000` items, `200` logs | Oldest ended non-favorite/non-hidden items auto-prune when full; `daily_quota` > 35d pruned |
| **Burst & Payload Guards** | Read 60/m, Write 30/m, Refresh 15/m, `16 KB` JSON, `15s` cooldown | Live counters available via `GET /api/usage` and inside **Settings** |

- **Streaming HTML Parser (`HTMLRewriter`)**: Parses `busca_andamento.asp` and `buscapos.asp` in a streaming pass without buffering full HTML responses in memory, keeping CPU time well under the 10 ms Free Tier invocation budget.
- **Minimal-Write D1 Delta Sync**: Queries existing `piece_id` rows in chunked `IN` batches and only writes newly discovered or changed lots to Cloudflare D1 (`leiloesbr-tracker-db`).
- **`robots.txt` Compliance**: Targets only public search catalog pages (`busca_andamento.asp` and `buscapos.asp`), staying out of all disallowed admin paths (`/painel`, `/cpxpsadmin`, `/painel_lbr`, `default-xps.asp`).

## Project Layout

- [`worker/schema.sql`](worker/schema.sql) — D1 SQLite schema (`saved_searches`, `items`, `search_items`, `settings`, `sync_logs`).
- [`worker/cloudflare.config.ts`](worker/cloudflare.config.ts) — Cloudflare Workers & D1 configuration template (configure real `ALLOWED_EMAILS`, `database_id`, and any optional passcode privately in Cloudflare Workers settings rather than committing to Git).
- [`worker/src/index.js`](worker/src/index.js) — HTTP API, static UI routes, optional passcode/Access auth, and Cron entrypoint.
- [`worker/src/scraper.js`](worker/src/scraper.js) — Streaming `HTMLRewriter` scraper, BRL price parser, BRT (`UTC-3`) date parser, and exclusion filtering.
- [`worker/src/db.js`](worker/src/db.js) — D1 queries, minimal-write delta sync, and staggered Cron scheduler.
- [`worker/src/ui.js`](worker/src/ui.js) — Self-contained desktop web UI, SVG favicon, and Web App Manifest.
- [`tests/test_local_checks.py`](tests/test_local_checks.py) — Offline JS syntax, schema, and feature marker unit checks.
- [`tests/test_live_and_units.py`](tests/test_live_and_units.py) — End-to-end verification suite against a target deployment (`LEILOESBR_BASE_URL`).
