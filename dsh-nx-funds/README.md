# Funds

A fund tracker workbench for the DSH Worktable. It is a port of the
[findfunds](https://github.com/andycai/findfunds) Go project into this package:
the same data model, indicators, ranking, recommendations, holdings ledger and
news feed, rendered as one responsive browser panel.

The workbench is called **Funds** in the Worktable drawer; the package keeps its
original id `dsh-nx-funds` because that id is the frame's storage key and the
name the Host row registers.

## What it does

- **Watchlist** — live NAV estimate, confirmed NAV, 1-week / 1-month / 1-year
  returns, tags, up-probability, sorting, filtering and one-glance summaries.
- **Fund detail** — NAV chart with MA20/MA60, period returns, moving-average
  signals, trend, volatility, Sharpe, max drawdown, top stock holdings and a
  next-week direction forecast.
- **Ranking** — top funds by type (stock / mixed / index / bond) and by any
  period, with quick add to the watchlist.
- **Picks** — percentile composite scores over a watchlist or market peer group,
  with the six score components shown separately.
- **Holdings** — buy/sell ledger, average cost, current value and P/L.
- **News** — the migrated fund-news cache, with a refresh that reaches East
  Money.
- **Responsive layout** — the same component tree renders a sidebar layout on a
  desktop browser and a bottom-tab layout on a phone; the breakpoints use
  container queries, so the docked panel on a narrow split also gets the phone
  layout. The tables become cards without a second component tree.
- **Dark and light themes** — chrome uses the frame's `--dsw-alias-*` tokens.

## The migrated database

The reference project's SQLite database is bundled at `data/fund.db` (3.6 MB:
73 funds, 57 watchlist rows, 30k NAV records, metrics, forecasts, 760 stock
positions and 149 news items), together with its `data/tag.json`.

On the first Host start the package copies that database to the user data
directory and then works on the copy:

```
~/.dsh/data/dsh-nx-funds/fund.db
~/.dsh/data/dsh-nx-funds/tag.json
```

The bundled files are never written to, so reinstalling the package does not
lose changes. The schema is exactly the reference schema (`fund_static`,
`fund_realtime`, `fund_metrics`, `fund_nav_history`, `fund_watchlist`,
`fund_holdings`, `fund_prediction`, `fund_stock_positions`, `fund_news`,
`system_version`), plus one `nx_meta` table for the last-sync timestamp.

The copy is seeded once. To re-import after the bundled database changes, stop
the Host, delete `~/.dsh/data/dsh-nx-funds/fund.db` (and its `-wal`/`-shm`
sidecars), and start it again; or point `databasePath` straight at the
reference project's live database if you want both tools to share one file.

The Host uses Node's built-in `node:sqlite`; Node 22.5 or newer is required
(Node 24 is what this checkout and the packaged profile run).

To use a database elsewhere, set `databasePath` (and optionally `tagPath`) in
the Host row's config:

```yaml
- insert:
    - id: dsh-nx-funds
      name: dsh-nx-funds
      config:
        databasePath: /absolute/path/to/fund.db
        tagPath: /absolute/path/to/tag.json
```

## The Host API

Everything under `/api/dsh-nx-funds`, all `auth: 'required'`:

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/state` | market clock, counts, tags, storage paths, versions |
| GET | `/funds` | watchlist with realtime data and returns |
| POST | `/funds` | add a fund (`{ code }`) |
| DELETE | `/funds/:code` | remove from watchlist |
| GET | `/funds/:code` | static + realtime + metrics + stats + forecast + positions |
| GET | `/funds/:code/history?days=` | NAV history |
| GET | `/funds/:code/stats` | recomputed technical statistics |
| GET | `/funds/:code/predict` | live up/down probability |
| PUT | `/funds/:code/tags` | replace tags (`{ tags }`) |
| GET | `/search?q=` | local search, with an upstream fallback |
| GET | `/market` | open/closed and refresh interval |
| GET | `/ranking?type=` | upstream ranking, local fallback |
| GET | `/recommendation?scope=&type=` | composite scores |
| GET/POST | `/holdings` | ledger and summaries |
| DELETE | `/holdings/transactions/:id` | remove a transaction |
| GET | `/holdings/nav?code=&date=` | nearest NAV for a date |
| GET | `/positions` | stock holdings overlap across the watchlist |
| GET | `/news`, POST `/news/fetch` | cached news |
| POST | `/admin/sync` | start a background sync (returns immediately) |
| GET | `/sync/status` | sync progress |
| POST | `/admin/compute-metrics`, `/admin/compute-prediction` | recompute derived data |

The service works offline. The only network paths are an explicit `sync`, a
ranking refresh, a remote search fallback and news fetch; each has a timeout and
a local fallback.

## Install

```sh
dsh plugin --profile web add "link:/path/to/dsh-nx-funds"
```

Then open the Worktable drawer and choose **Funds**. The first start seeds the
migrated database; the panel reads it immediately.

## Development

```sh
node --check client.js
node --test "tests/*.test.js"
```

The Host half lives in `index.js`; `lib/db.js` owns SQLite, `lib/stats.js`
is a direct port of the Go indicators, `lib/remote.js` contains the upstream
clients and `lib/service.js` composes them. The browser half is one bundle in
`client.js` and is loaded by the Worktable frame's module loader.

## Attribution

The data model and analysis logic come from the MIT-licensed
[findfunds](https://github.com/andycai/findfunds) project. Fund data is fetched
from public East Money and Sina Finance endpoints when synchronising.
