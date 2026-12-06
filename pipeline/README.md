# pipeline

Build-time data jobs (fetch, validate, run module build hooks). See docs/plan/ARCHITECTURE.md.

## Commands

- `npm run data:update`: fetch prices and halvings, validate, run module build hooks. Idempotent: a same-day re-run writes nothing.
- `FORCE_FAIL=coinmetrics npm run data:update` (or `bitstamp`, `mempool`, or a comma-separated mix): rehearse a source outage.
- `npm run validate:data`, `npm run build:modules`, `npm run reconstruct:vintages [dir]`.

The daily run is `.github/workflows/data-update.yml` (01:17 and 07:17 UTC); it commits only when `data/` changed, then calls the deploy hook.
