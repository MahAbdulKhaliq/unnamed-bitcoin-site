# Chart-live QA guide

For a reviewer with no memory of the build. Read [DESIGN.md](DESIGN.md) first. Repo: G:\Work\bitcoin-site. Windows, Node only (`node -e` for scripting). Never touch port 4321 (the owner's dev server) and never print `.env*`.

## Setup

1. `npm ci` if `node_modules` is missing.
2. Gate: `npx tsc --noEmit -p .`, `npm run lint`, `npm run depcruise`, `npm test`, `npm run check`, `npm run build`, `npx playwright test` (builds and serves its own preview on 4322). All must pass.
3. For looking: `node .claude/skills/verify/scripts/verify.mjs launch` (preview on 4329), `... stop` when done. Astro allows one preview per project: stop 4329 before `npx playwright test`.

## Requirements and how to check them

| ID | Requirement | How to check |
|---|---|---|
| M1 | Provisional low is the lowest daily close in the open bottom window | `extremes.test.ts`; on /power-law/ the note says "($42,835, daily close)" for 2026-12-05 (or the current low), and hovering that marker shows the close |
| M2 | No model code emits `intraday`; old vintages still validate | `grep -rn "'intraday'" src/modules` shows only types; `npm test` (schema tests) |
| M3 | Bottom line passes through the provisional low with the default anchor | tooltip on the low's date: Bottom line within $1 of the close |
| P1 | Chart sits on a distinct panel in light and dark | screenshots; axe clean |
| Z1 | Drag box zooms both axes; wheel zooms at the cursor; middle-drag pans; double-click and Reset zoom restore | zoom.spec; by hand with a mouse |
| Z2 | Phone: two-finger pinch and pan; one finger still scrolls and drives the tooltip | zoom.spec (CDP touch); chart-rules tap tests |
| Z3 | Ticks stay readable at every zoom: 1 January, month or day ticks, never touching | unit tests for `ticksFor`; zoom to 2 years, 3 months, 2 weeks and look |
| Z4 | Default view unchanged: 16/7/5 ticks, probes empty, labels as before | chart-rules, chart-labels specs |
| Z5 | Labels never leave the plot or overlap when zoomed | zoom.spec reads `__powerLaw.labels()` after zooming |
| L1 | Page fetches newer daily closes and a live price from Coin Metrics, no redeploy | network tab on /power-law/: requests to community-api.coinmetrics.io; live.spec with routed responses |
| L2 | Status line names the live price, its time, when it was checked, the data date and when the site data was updated | read it; live.spec |
| L3 | Failure: committed data stays, the line says the live price is unavailable | live.spec; block the domain in devtools and reload |
| L4 | Polling every 60 s only while the tab is visible | live.spec |
| L5 | Fit, extremes and validation unchanged by live data | compare the settings inputs before and after a routed new close |
| C1 | Candle toggle in settings, `c=1` in the URL, off by default | candles.spec |
| C2 | Daily or weekly candles where at least 3 px wide, monthly otherwise (the default view included); the hint names a weekly or monthly size; switching candles off restores the default view exactly; green up, red down | candles.spec, candles.test; zoom in and out by hand |
| C2b | "Candle size" picks Daily, Weekly or Monthly at any zoom (cs= in the URL, restored from a link); "Fit the zoom" is the default and drops cs; the select is disabled while candles are off; no hint for a picked size | candles.spec "the reader can pick…", urlState.test; pick each size at the default view and at 6 weeks by hand |
| C3 | Tooltip shows Bitstamp O/H/L/C beside the Coin Metrics close | hover a known day, compare with `data/prices/btc-ohlc.json` |
| C4 | OHLC data committed from Bitstamp only, schema-valid; prices file v2 has no `low` | schema tests; read both files' headers |
| A1 | axe clean in light, dark and stale; no overflow at 375 px | a11y.spec |

## Edge cases and failure paths

- Zoom to the far right (2040–2051): no price data, lines only; ticks still sensible.
- Zoom then change a parameter or preset: the range holds and lines redraw.
- Zoom then switch light/dark: colours follow, range holds.
- Live API returns nothing new: no new points, status line still shows the check time.
- Live API returns a close below the bottom line: the line turns blue there; the fit does not change.
- Candles on at the full view: monthly candles drawn (owner change L7.2), hint "Monthly candles at this zoom; zoom in further for daily ones."; switching candles off restores the plain chart exactly.
- Candles on with the live API down: committed candles show; no partial candle.

## Results

| ID | Result (pass/fail) | Evidence |
|---|---|---|
| M1 | | |
| M2 | | |
| M3 | | |
| P1 | | |
| Z1 | | |
| Z2 | | |
| Z3 | | |
| Z4 | | |
| Z5 | | |
| L1 | | |
| L2 | | |
| L3 | | |
| L4 | | |
| L5 | | |
| C1 | | |
| C2 | | |
| C2b | | |
| C3 | | |
| C4 | | |
| A1 | | |
