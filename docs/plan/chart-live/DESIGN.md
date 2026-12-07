# Design: live chart data, closes everywhere, zoom, candles, a chart panel

Approved by the owner 2026-12-06. Changes made while building are marked "(Changed while building: …)".

## Context

Your requests (2026-12-06), and what I found:

1. **"Last checked" and no redeploys.** The daily job already fetches the Coin Metrics close at 01:17 UTC (retry 07:17), but it commits and redeploys only when a new close arrives. The page can't know about runs that found nothing new. You asked whether semi-live data is possible without deploys. It is:
   - Coin Metrics' community API answers browsers directly (`access-control-allow-origin: *`), for both the daily close (`PriceUSD`) and a 1-minute reference rate (`ReferenceRateUSD`, e.g. $46,250.70 at 22:25 UTC today).
   - Bitstamp's daily OHLC endpoint does too.
   - No CSP is set on the site, so the page can call them as-is.
2. **The Dec 5 provisional low is the $40,782.16 Bitstamp intraday low** (`extremes.ts:46-48`, `basis: 'intraday'`), by design from the prototype. Confirmed extremes already use closes. You chose closes everywhere: the provisional low becomes the $42,835.44 close.
3. **Zoom:** you chose the full set.
   - Desktop: drag a box to zoom (both axes), mouse wheel zooms at the cursor, middle-drag pans, double-click or a Reset zoom button restores.
   - Phones: two-finger pinch and pan; one finger still scrolls the page and drives the tooltip.
4. **Candles:** an optional toggle, if the data allows. Bitstamp has full daily OHLC from 2011-08-18, so it does.
5. **The chart blends into the page:** it gets its own panel.

## Approach

Five phases, each ending green on the full gate and committed. Plan files go in `docs/plan/chart-live/{DESIGN,CHECKLIST,QA}.md`, per the global flow.

### L1 Closes everywhere (model)
- **Model:** `src/modules/power-law/model/extremes.ts`. The provisional low becomes the lowest **close** in the open bottom window, with `basis: 'close'`. The `'intraday'` value stays in the vintages schema and type, so that past vintages still validate, but the model no longer emits it.
- **Page note:** `Page.astro:130` reads the basis ("…($42,835, daily close) is provisional") instead of hard-coding "intraday".
- **Regenerate the committed module outputs** (vintages append one entry; validation.json; bootstrap.json) by running the module build hooks locally, offline, not the network fetch.
- **Tests:** update the real-data pins to the new values:
  - `extremes.test.ts:29,68-73,114-118`
  - `run-modules.test.ts:123-149` (move its test day by editing the close, not `r[2]`; recompute 0.327)
  - `validation.spec.ts:21`
  - `projections.test.ts` (check it; the provisional low is excluded from offsets, so it should hold)
- **Left as is:** the golden master, the oracle and `tests/fixtures/prototype-2026-12-05.json`. They are a record of the prototype ($40,800 intraday) and never call detection.
- **Docs:** note the change in `docs/plan/DESIGN.md` §125 and ARCHITECTURE.md.

### L2 Chart panel
- **New token `--plot`:** light `#f4f3ef`, dark `#232322`. The chart `.wrap` gets that background, a 1 px `--grid` border, `--radius` and `--sp-3` padding.
- **Pixel probes:** the background is CSS behind the canvas. The no-shading probes read canvas alpha, so they still pass.
- **Contrast:** check the axis text and grid contrast on the new ground with axe and screenshots.
- **Docs:** root `DESIGN.md` gains the panel (an exception to "no boxed panels", for the plot only).

### L3 Zoom and pan
Written in our own code, with no plugin. Our range drives the scales and ticks directly, and the maths can be unit-tested.
- **`src/lib/chart/zoom.ts` (pure):** a range `{x:[min,max], y:[min,max] | null}` in log space.
  - `zoomAt(range, focal, factor)`
  - `panBy(range, dxFrac, dyFrac)`
  - `fromBox(pixels → values)`
  - `clamp` to x within 2010–2051, at least 30 days wide, and y within 1e-3…1e8
- **`src/lib/chart/zoomInput.ts`:** wires the input to the canvas.
  - **Mouse:** left-drag draws a box (drawn by the annotations plugin, an outline with no fill), wheel zooms at the cursor, middle-drag pans, double-click resets.
  - **Touch:** two-finger pinch zooms and two-finger drag pans (via `touch-action: pan-y` plus our own handlers). One finger keeps today's tap and drag tooltip.
- **`PowerLawChart.ts`:**
  - x `min`/`max` come from the view range, and y is set only when zoomed (auto otherwise).
  - `GRID` is resampled over the visible x range.
  - Labels place only markers inside the visible area.
  - The handle gains `range()`, `setRange()` and `resetZoom()` (on `window.__powerLaw`).
  - A "Reset zoom" button under the chart appears when zoomed.
- **`yearTicks(width)` becomes `ticksFor(min, max, width)`.**
  - At the full range it returns exactly today's 16/7/5 lists, so the existing tests are unchanged.
  - Zoomed in, it gives 1 January ticks within the range, thinned to fit the width. Below about 2 years it switches to the 1st of each month ("Mar 2024"), and below about 2 months to days. This extends the "ticks on 1 January" rule to zoom, recorded as a design change.
- **Zoom is not stored in the URL**, to keep the scope small.
- *(Changed while building, 2026-12-06:)*
  - **The wheel zooms only with Ctrl/⌘ held** (a trackpad pinch sends Ctrl+wheel, so it works too). A bare wheel scrolls the page, because the chart sits in a scrolling page and would otherwise trap the scroll. A hint line under the chart says how to zoom; on touch screens it says "Pinch with two fingers".
  - **A time-only zoom fits the price axis** to what is visible. The default view keeps Chart.js's own price range, so it is identical to before.
  - *(After QA, 2026-12-06; redone after the re-check:)* **Tick labels carry their context, by axis level.** A year axis reads "2024". A month axis reads "Mar", with the year on the first tick and on every tick whose year differs from the tick before it ("Nov 2025, Feb 2026"), so a year change is marked even when its 1 January was thinned out. A day axis reads "5", with the month when it changes ("Dec 3") and month, day and year on the first tick and at each year change ("Jan 1, 2027"). A unit-test sweep of 1,200 zoomed axes checks that each names a month, marks every year change and keeps labels clear.
  - **The box-to-range conversion is written inline** in `zoomInput.ts` (two `getValueForPixel` calls and `clampSpan`), not as a separate `fromBox`. It is covered by the e2e box-zoom test.
  - **Ticks use the coarsest level that gives at least 3**, so a 2–3 month zoom on a wide screen shows three month ticks. Accepted as readable.
  - **The zoomed price axis gets round labels about every 60 px** via `logTicks`, which moved from the percentile module to `src/lib/chart/logTicks.ts` and gained an evenly stepped fallback for narrow ranges. The default view keeps the powers of ten.
  - **Ctrl+wheel and pinch keep the day under the cursor:** after a zoom they pan back by however far the plot edge moved when the price labels changed width.

### L4 Live data, without redeploys
- **`src/modules/power-law/ui/live.ts`.** After load, the browser fetches:
  - Coin Metrics `PriceUSD` daily from the day after the last committed close. Any new closes are appended to the price line, coloured by zone like the rest.
  - The latest 1-minute `ReferenceRateUSD`, drawn as a hollow "Live price" point at the current time, linked to the last close by a dotted segment. The tooltip shows it.
- **Polling:** every 60 s while the tab is visible, backing off on errors. If a fetch fails, the committed data stays and the status line says so.
- **Fit unchanged:** the fit, extremes, projections and validation stay as built; the note says "fit as of …".
- **The daily job and its redeploy stay as they are** (once a day, only when a close is new). They keep the fits, validation and percentile page current (the percentile page was retired on 2026-12-07; see [../standing/DESIGN.md](../standing/DESIGN.md)). No timestamp commits.
- **Status line under the chart:** "Live price $46,251 at 22:25 UTC (Coin Metrics reference rate; checked 22:26). Daily closes to Dec 6: Dec 5 from the site's data (updated Dec 6, 03:05 UTC), Dec 6 fetched live." On failure: "Live price unavailable; data to Dec 5 (updated …)."
- **Refactor `PowerLawChart.ts`:** `priceT`, `lastData` and `zones` are read from the current data, not captured at creation, so appended closes and the live point flow through the tooltip, zones and dashes.
- **Scope:** the home and percentile pages stay build-time. *(Owner change, 2026-12-07)* the percentile page is retired; its readout on /power-law/ is computed in the browser.
- **Tests:**
  - A shared Playwright fixture routes the Coin Metrics URLs. The default is a fixed "no new data" response, so the existing specs stay deterministic.
  - New specs cover a new close, the live point and tooltip, a failure message, and polling paused when hidden.
  - Unit tests cover response parsing.
- *(Changed while building, 2026-12-06:)*
  - **The key gains "Live price since the last close (dotted, hollow point)"** under Price. Otherwise the hollow point reads as a provisional marker.
  - **The status line spells out dates and "UTC" in full**, for example "Daily closes to Dec 6, 2026: to Dec 5, 2026 from the site's data (updated Dec 6, 03:05 UTC), Dec 6, 2026 fetched live." With no new close, it ends "; no newer close yet."
  - **The fit's dashes still start at the last committed close.** Closes fetched live lie outside the fitted data, so the lines are dashed over them.
  - **The default route is set per browser context**, not per page, so a second page opened in a test sees it too.
  - *(After QA, 2026-12-06:)* **A check whose closes request fails** keeps the closes an earlier check fetched, and the status line adds "Newer closes could not be checked." A quick hide and show during a check no longer starts a second chain of checks. A page that throws while drawing one result is logged to the console and still gets the next check. An answer of the wrong shape (valid JSON, but not the expected rows) counts as that request failing, so it cannot stall the checks either.

### L5 Candles (optional toggle)
- **Data:** a new committed file `data/prices/btc-ohlc.json` with Bitstamp daily OHLC (2011-08-18 on), plus a schema and a pipeline step.
  - `pipeline/sources/bitstamp.ts` already pages the full history; it will also keep open and high.
  - The `low` column then moves out of `btc-usd.json` (prices schema v2: closes only), since the model no longer uses it.
  - The file is published as a static endpoint (`/data/btc-ohlc.json`) and fetched only when candles are switched on.
- **Toggle:** "Candles (Bitstamp OHLC)" in Model settings, with URL `c=1`.
- **Drawing:** a plugin draws the visible days as candles.
  - Wick from high to low, body from open to close.
  - Coloured by zone like the line; up days are hollow, down days filled.
  - Today's partial candle comes live from Bitstamp's OHLC endpoint.
  - Candles draw only when each is at least 3 px wide. Wider ranges keep the line, with the hint "Zoom in to see candles". At the default full view nothing changes, so the probes and rules hold.
- **Tooltip:** shows Bitstamp O/H/L/C beside the Coin Metrics close.
- **Key:** gains a candle entry. Credit for Bitstamp is already in the source list.
- *(Changed while building, 2026-12-06:)*
  - **The key's candle entry shows only while candles are on.**
  - **A hint line under the chart:** "Loading candles…", then "Zoom in to see candles: each day needs at least 3 px." It is hidden while candles are drawn. If the file can't be fetched, it says candles are unavailable and the close line stays.
  - **The 3 px test is measured at the last visible day**, since days narrow to the right on a log axis. Where candles are drawn, the close line is hidden; before the first candle (2011-08-18) it stays.
  - **Tooltip rows:** "Bitstamp open", "Bitstamp high", "Bitstamp low" and "Bitstamp close". The day still trading adds " (so far)" to the last three and is drawn with a dashed outline.
  - **Live candles:** Bitstamp's days after the committed file are fetched when candles are switched on and again with each live check.
  - **Presets:** the candle and uncertainty toggles are display settings. A preset keeps them, and they never make the view "custom".
  - *(Owner change, 2026-12-07:)* **Candles are green and red, and merge as you zoom out.** A candle is green when it closes at or above its open and red when it closes below; both bodies are filled, and the one still trading has a dashed, hollow body. This replaces the zone colours, which drew every recent candle grey. Zoomed out, candles merge into weeks (Monday to Sunday, UTC) and then calendar months: the chart draws the finest of day, week or month whose last visible candle is at least 3 px wide, so candles show from about 7 years down at 1280 px instead of only below a few months. A merged candle takes its first day's open, the highest high, the lowest low and its last day's close, and stays partial until its last day is in. The tooltip names it ("Bitstamp week open"). The hint reads "Weekly candles at this zoom; zoom in further for daily ones." (or Monthly), and, later the same day, the owner chose **monthly candles by default**: monthly is the coarsest size and is drawn however narrow, so switching candles on changes the default full view too (about 1.5 px a recent month at 1280 px, under 1 px on a phone, where recent years read as a dense green and red stripe). The 3 px test now only chooses daily or weekly over monthly. The "zoom in to see candles" hint is gone, and the test that the default view is byte-identical with candles on became a test that switching them off restores it exactly. The colours are #15803d and #dc2626, each at least 3:1 against both plot panels.
  - *(Owner change, 2026-12-07:)* **The reader picks the candle size.** A "Candle size" select beside the candle toggle offers "Fit the zoom" (the default, the behaviour above), Daily, Weekly and Monthly. A picked size is drawn at every zoom, however narrow, and the zoom hint is hidden. The choice is in the URL as `cs=day|week|month` (absent for "Fit the zoom"), is disabled while candles are off, and, like the toggles, is not part of a preset.
  - *(After QA, 2026-12-06:)* **The close line is hidden only on days that have a candle**, so a live close Bitstamp has no candle for is still drawn. **The OHLC step catches up after a pause:** it fetches from the day after the stored file when that is more than 30 days back, instead of failing on a gap every run. **The daily job commits whenever anything under `data/` changes**, the OHLC file included. A new Bitstamp candle normally arrives with the new close anyway, so this adds a deploy only when Bitstamp revises a recent day. The site keeps working without that deploy.

### L6 Finish
- Screenshots of the power-law page at 1280 and 375 px, in light and dark, zoomed and not, with candles on and off.
- Update the verify feature files (power-law-chart, controls) and the root `DESIGN.md`.
- Run the `qa-reviewer` against `docs/plan/chart-live/QA.md`. Fix what it finds, re-check, then commit and push.

## Critical files
- **Model:** `src/modules/power-law/model/extremes.ts`
- **Page and chart:** `src/modules/power-law/Page.astro`, `src/modules/power-law/ui/PowerLawChart.ts`, `src/modules/power-law/ui/Controls.ts`
- **New:** `src/lib/chart/zoom.ts`, `src/lib/chart/zoomInput.ts`, `src/modules/power-law/ui/live.ts`, candle plugin, `data/prices/btc-ohlc.json` with its schema
- **Changed library files:** `src/lib/chart/yearTicks.ts` (`ticksFor`), `src/styles/site.css` (`--plot`)
- **Pipeline:** `pipeline/sources/bitstamp.ts`, `pipeline/steps/update-prices.ts`, `data/schema/prices.schema.json` (v2)
- **Tests:** `tests/e2e/chart-page.ts` (route fixture, new handle methods), plus new specs `zoom.spec.ts`, `live.spec.ts`, `candles.spec.ts`

## Kept (must stay green)
- **Chart rules** at the default full view:
  - tooltip by date
  - 16/7/5 ticks with a 3 px gap
  - no fills, and the four probe pixels empty
  - zone colours
  - dash patterns
- **Page contract:** dataset labels, tooltip format, ids and data-* hooks, table indices, the dark background `#1a1a19`.
- **Accessibility:** axe clean in light, dark and the stale state; no overflow at 375 px.
- **Data rules:** never commit Coinbase or Yahoo data; ChartInspect stays local-only.

## Verification
1. Full gate per phase:
   - `npx tsc --noEmit -p .`
   - `npm run lint`
   - `npm run depcruise`
   - `npm test`
   - `npm run check`
   - `npm run build`
   - `npx playwright test`
2. **By hand** in the verify preview:
   - drag-zoom, wheel, middle-drag and double-click reset with a real mouse;
   - pinch and pan at 375 px with touch emulation;
   - the status line updating against the live API (network on);
   - the candle toggle, zoomed in and out.
3. **The provisional low:** the tooltip and note show $42,835 (daily close) on 2026-12-05, and the bottom line passes through it.
4. **Independent QA:** `Run QA: follow docs/plan/chart-live/QA.md against docs/plan/chart-live/DESIGN.md and report every gap.`
