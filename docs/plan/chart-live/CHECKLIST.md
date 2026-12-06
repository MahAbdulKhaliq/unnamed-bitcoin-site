# Chart-live checklist

Build in order; tick an item only when its *Done when* is verified, with the evidence in italics beneath it. Plan: [DESIGN.md](DESIGN.md). Each phase ends with the full gate green (`npx tsc --noEmit -p .`, `npm run lint`, `npm run depcruise`, `npm test`, `npm run check`, `npm run build`, `npx playwright test`) and a commit pushed to main.

## L1 Closes everywhere

- [x] **L1.1 Provisional low on closes**: `src/modules/power-law/model/extremes.ts` picks the lowest close in the open bottom window, `basis: 'close'`; real-data and synthetic tests updated (`extremes.test.ts`, `run-modules.test.ts`, `projections.test.ts` checked).
  Done when: `extremes.test.ts` pins `['2026-12-05', 42835.44…, 'provisional', 'close']` and `npm test` is green.
  *Verified 2026-12-06: extremes.ts picks every extreme on the close (the open-bottom-window intraday branch removed; statusOn still marks it provisional). extremes.test pins ['2026-12-05', close, 'provisional', 'close']; synthetic tests now say the open window ignores intraday lows. Module history rebuilt under the new rule (npm run reconstruct:vintages from an empty vintages dir, then build:modules): no 'intraday' left in any vintage; past provisional bottoms in 2018/2022 moved to closes too. Walk-forward bottom error 0.327 -> 0.303 (run-modules.test updated). npm test 235 passed. (Changed while building: the whole reconstructed history was regenerated, not one vintage appended, because reconstruct.test refits every vintage from data.)*
- [x] **L1.2 Page note and outputs**: `Page.astro` note reads the basis ("daily close"); committed module outputs (vintages, validation.json, bootstrap.json) regenerated offline; `validation.spec.ts` regex updated; DESIGN/ARCHITECTURE notes.
  Done when: `/power-law/` says "($42,835, daily close) is provisional"; the tooltip on the 2026-12-05 marker shows $42,835; the bottom line passes within $1 of it; the full gate is green.
  *Verified 2026-12-06: Page.astro note reads '($42,835, daily close) is provisional' (seen on the dev server); the model gives the provisional low 2026-12-05 at 42835.44 (close) and the bottom line there at 42835.44 (scratchpad l1check.ts through power-law/public.ts). validation.spec regex updated. Module outputs regenerated (vintages, validation.json, bootstrap.json). docs/plan/DESIGN.md and ARCHITECTURE.md note the change. Full gate: tsc, lint, depcruise, vitest 235, astro check 0 errors, playwright 98.*

## L2 Chart panel

- [x] **L2.1 `--plot` panel** behind the chart (`site.css` token, `.wrap` background, hairline border, radius, padding).
  Done when: screenshots at 1280 and 375 in light and dark show a distinct panel; chart-rules probes, tick and label specs and axe all green.
  *Verified 2026-12-06: --plot token (#f4f3ef light, #232322 dark) in site.css; .wrap is a panel with a hairline border and radius that reaches into the page margin by its padding, so the canvas keeps the column width (tick tiers unchanged: 992 px still gives 16 ticks); full-bleed with no side borders under 600 px. Tooltip moved inside #chart so its canvas coordinates still match. Screenshots .claude/verify-evidence/chart-live/pl-{1280,375}-{light,dark}.png show a distinct panel. Full gate: vitest 235, astro check 0 errors, playwright 98 (probes, ticks, labels, axe green).*

## L3 Zoom and pan

- [x] **L3.1 `src/lib/chart/zoom.ts`** (pure): `zoomAt`, `panBy`, `fromBox`, `clamp` in log space, with unit tests.
  Done when: tests cover focal-point invariance, pan by a fraction, box to range, and every clamp limit.
  *Verified 2026-12-06: src/lib/chart/zoom.ts (clampSpan, zoomSpan, panSpan, isFull; X_LIMITS 2010-2051 and >=30 days, Y_LIMITS $0.001-$100M and >=5%) with zoom.test.ts, 8 tests: focal value stays put and log width scales, zoom out to the full axis, minimum spans, pan by a fraction keeps width and stops at the ends, reversed spans ordered, out-of-range spans pulled back, over-wide spans become the full axis.*
- [x] **L3.2 `ticksFor(min, max, width)`** replaces `yearTicks(width)`: full range returns today's 16/7/5 lists; zoomed ranges give 1 January, month or day ticks that fit.
  Done when: unit tests pass for full, multi-year, sub-2-year and sub-2-month ranges, and `chart.test.ts` year lists are unchanged.
  *Verified 2026-12-06: yearTicks.ts gains ticksFor(min, max, chartWidth) and tickLabel(t). Full axis returns the fixed 16/7/5 lists (chart.test year lists unchanged); a zoomed range uses the coarsest of 1 January, 1st-of-month or days that gives >= 3 ticks, thinned left to right so estimated label boxes keep a 12 px gap and stay inside the plot. Labels: year on 1 Jan, month name on the 1st, else the day. chart.test.ts: full, multi-year (2020-2024 at 1200 px), sub-2-year months, sub-2-month days, clearance at 375/320 px. src/lib/chart 24 tests passed.*
- [x] **L3.3 Chart wiring**: range-driven scales, GRID resampled, labels for visible markers only, handle `range()/setRange()/resetZoom()`, Reset zoom button.
  Done when: `setRange` to 2020–2024 shows ticks within it, lines stay smooth, labels inside the area; reset restores the full view; existing chart specs green.
  *Verified 2026-12-06: PowerLawChart keeps a range (null = default view); x min/max from it, price axis from the gesture or fitted to visible closes, lines and markers; lines resampled to 400 points over the visible span; whiskers and labels clipped to the plot and labels requested only for visible markers; handle range()/setRange()/resetZoom()/zoomed(); Reset zoom button shown only when zoomed. Zoomed price axis labelled by logTicks (moved to src/lib/chart/logTicks.ts). zoom.spec: 2019-06..2024-06 gives ticks 2020..2024, 400 line samples inside the span, every visible close on screen, Reset restores 16 ticks and hides the button. Screenshots zoom-{years,months,days}-{1280,375}-{light,dark}.png. Existing chart specs unchanged and green.*
- [x] **L3.4 Input**: drag box, wheel at cursor, middle-drag pan, double-click reset; two-finger pinch and pan; one-finger tooltip unchanged.
  Done when: `tests/e2e/zoom.spec.ts` drives each gesture with the real mouse or CDP touch and checks the resulting range; chart-rules tap and drag tests stay green.
  *Verified 2026-12-06: src/lib/chart/zoomInput.ts plugin. zoom.spec (real mouse / CDP touch): box drag zooms to 2017-2022 x $1k-$100k within 5 days and 10%; double-click resets; a click is not a zoom; a flat box zooms time only with a fitted price axis; bare wheel scrolls the page and leaves the chart; Ctrl+wheel narrows the span and keeps 2020-01-01 under the cursor within 3 days; middle-drag pans both axes keeping their log widths; zoom survives a preset change; two-finger pinch at 375 px halves the span and shows Reset zoom, labels readable. chart-rules tap/drag tests green. Full gate: vitest 248, astro check 0 errors, playwright 105. (Changed while building: Ctrl/⌘+wheel instead of bare wheel; see DESIGN.md.)*

## L4 Live data

- [x] **L4.1 `live.ts`**: fetch Coin Metrics daily closes after the last committed date and the latest 1-minute reference rate; parse, poll every 60 s while visible, back off on errors.
  Done when: unit tests cover parsing, empty responses and error handling.
  *Verified 2026-12-06: src/modules/power-law/ui/live.ts: closesUrl (start the day after the committed data), RATE_URL, parseCloses, parseRate, checkLive (each request may fail alone; ok=false), statusText, utcTime, tAtMs, startLive (checks now, then every 60 s while visible, doubling to 10 min after a failure, paused when hidden). live.test.ts, 10 tests: parsing incl. bad rows and empty bodies, URLs, both answered, one failing (429) and offline, every status-line case, UTC times, fractional t. Polling while hidden is covered in live.spec (L4.2).*
- [x] **L4.2 Chart and status line**: new closes extend the price line (zones, tooltip, dashes follow); a hollow "Live price" point with a dotted link; the status line under the chart.
  Done when: `tests/e2e/live.spec.ts` (routed API) shows a new close in the tooltip, the live point and its tooltip, the status text, the failure text, and no requests while the tab is hidden; all other specs run with a default "no new data" route and stay green.
  *Verified 2026-12-06: tests/e2e/live.spec.ts, 4 tests on a routed API with the browser clock pinned: a newer close ends the BTC price line and shows in the tooltip; the hollow 'Live price' point (dash [2,3]) follows it and its tooltip row reads the rate; the status line equals statusText() exactly, including '; no newer close yet'; a 500 on both requests gives 'Live price unavailable (checked …)' with the committed data only; the hidden tab makes no requests over 10 fake minutes, then one check on return and one a minute. tests/e2e/test.ts routes the API to 'no new data' per browser context for every other spec. Full gate: tsc, lint, depcruise, vitest 258, astro check 0 errors, build, playwright 109. By hand on the real API (dev server): live point $45,781 at Dec 6, 22:59 UTC, linked by a dotted segment to the Dec 5 close, with the status line under the chart; the key gained a 'Live price' entry.*

## L5 Candles

- [x] **L5.1 OHLC data**: `data/prices/btc-ohlc.json` with schema and pipeline step from Bitstamp; prices schema v2 without `low`; pipeline tests updated.
  Done when: `npm run data:update` (or its offline equivalent) writes a valid file; schema and pipeline tests green.
  *Verified 2026-12-06: data/schema/ohlc.schema.json and prices schema v2 ([date, close, src]); types regenerated. pipeline/sources/bitstamp.ts keeps open/high/low/close and refuses an inconsistent candle. pipeline/steps/update-ohlc.ts (first run from 2011-08-18, then the last 30 days laid over the stored candles; no write when unchanged; updateOhlcOrKeep only warns) wired into `data:update` after the prices; checkOhlc in validate.ts and `validate:data`. update-prices no longer keeps lows and asks Bitstamp only for 30 days. Real run of the step against Bitstamp wrote data/prices/btc-ohlc.json (5,589 candles, 2011-08-18 to 2026-12-05; a second run: unchanged); btc-usd.json migrated in place (same dates, closes, sources and fetchedAt); `validate:data` all ✓; `build:modules` unchanged. Tests: update-ohlc.test (5), sources, schema, validate, update-prices, force-fail updated; full gate: vitest 263, astro check 0 errors, build, playwright 109.*
- [ ] **L5.2 Candle toggle and drawing**: `/data/btc-ohlc.json` endpoint fetched on demand; "Candles (Bitstamp OHLC)" toggle with `c=1`; candles drawn when at least 3 px wide, else the line and a hint; live partial candle; tooltip O/H/L/C; key entry.
  Done when: `tests/e2e/candles.spec.ts` checks the toggle and URL, candles appear only when zoomed in, the tooltip shows O/H/L/C for a known day, and the default view is unchanged (probes, rules green).

## L6 Finish

- [ ] **L6.1 Look, docs**: screenshots (1280/375, light/dark, zoomed, candles); root `DESIGN.md` and verify feature files updated.
  Done when: screenshots saved under `.claude/verify-evidence/chart-live/`; docs describe the built behaviour.
- [ ] **L6.2 Independent QA**: `qa-reviewer` against [QA.md](QA.md); findings fixed and re-checked.
  Done when: the reviewer's findings are fixed or recorded, and the re-check is green.
