# pipeline

Build-time data jobs (fetch, validate, run module build hooks). See docs/plan/ARCHITECTURE.md.

## Commands

- `npm run data:update`: fetch prices and halvings, validate, run module build hooks. Idempotent: a same-day re-run writes nothing.
- `FORCE_FAIL=coinmetrics npm run data:update` (or `bitstamp`, `mempool`, or a comma-separated mix): rehearse a source outage.
- `npm run validate:data`, `npm run build:modules`, `npm run reconstruct:vintages [dir]`.
- `npm run data:private -- <metric> [from] [to]`: local only. Fetches one daily bitcoin on-chain metric from ChartInspect (`/api/v1/onchain/<metric>`, e.g. `mvrv-z-score`) into the gitignored `data/private/chartinspect/<metric>.json`. Needs `CHARTINSPECT_API_KEY=...` in `.env` (gitignored; on-chain routes need a Pro key). ChartInspect's terms allow personal use only and forbid redistribution, so nothing that builds the site may read `data/private/`. The depcruise rule `no-private-data` blocks imports of it; a plain file read is outside what depcruise sees. Never commit or deploy this data without ChartInspect's written permission.

The daily run is `.github/workflows/data-update.yml` (01:17 and 07:17 UTC); it commits only when `data/` changed, then calls the deploy hook.
