# Architecture

**Source:** the Architecture section of [DESIGN.md](DESIGN.md), approved 2026-12-05. Update both together; record who accepted any deviation below.

### Shape chosen (and the alternative)

- **A (chosen): one Astro static site**, organised as `src/lib` (shared, framework-free TypeScript), `src/modules/<id>/` (self-contained modules) and `pipeline/` (Node build-time jobs). Module boundaries are enforced by a **dependency-cruiser** rule in CI.
- **B (rejected): npm workspaces**, with one package per module plus a Vite multi-page app. It gives the same boundaries, enforced by package.json, but costs more config and duplicates the page shell. A lint rule gives the same guarantee for less.

**Why Astro over plain Vite multi-page:** a shared layout plus one page per module is Astro's core feature (layouts, file routing, zero JavaScript by default, charts as islands). Plain Vite would need a templating plugin to share the shell. The choice isn't close, so no spike. Output is static (`output: 'static'`), which Vercel and GitHub Pages both serve, so moving to Pages later changes nothing.

### Repository layout
```
data/                                    ← committed data layer (the only state the pipeline owns)
  schema/{prices,halvings,vintages,validation}.schema.json
  prices/btc-usd.json                    daily closes, cutoff 00:00 UTC next day (schema v2: [date, close, src])
  prices/btc-ohlc.json                   Bitstamp daily candles [date, open, high, low, close] from 2011-08-18, for the candle view
  chain/halvings.json                    past halvings from block timestamps + future estimates with ranges
  modules/power-law/
    vintages/<year>.json                 fit snapshots, appended only when params/extremes change
    validation.json                      walk-forward + LOCO report
pipeline/
  sources/{coinmetrics,bitstamp,mempool}.ts   one fetcher per source → common Row type
  steps/{update-prices,update-halvings,validate,run-modules}.ts
  cli.ts                                 `npm run data:update` = all steps, idempotent
src/
  lib/
    time.ts                              GENESIS, tOf(date), dateOf(t), UTC-day helpers
    stats/{ols,rng}.ts
    data/{types.ts (generated from schema), load.ts}
    chart/{setup.ts (tree-shaken Chart.js), theme.ts, dateTooltip.ts, yearTicks.ts, format.ts}
  layouts/Base.astro                     header, nav built from the module registry, footer (disclaimer + CC BY-NC credit)
  modules/
    registry.ts                          list of SiteModule manifests
    power-law/
      module.ts                          manifest
      public.ts                          the only cross-module import surface (bands(), loadLatestFit())
      model/{extremes,fit,bands,invariants,project}.ts   pure, shared by pipeline and browser
      build.ts                           pipeline hook: detect → fit → vintage → validation
      config/extremes.json               windows (halving-relative), overrides, exclusions
      config/prototype.json              the prototype's params, offsets and assumed halvings (preset + golden master)
      ui/{PowerLawChart.ts, Controls.ts, urlState.ts}
      Page.astro
      tests/
  pages/                                 thin route files that render each module's Page.astro
tests/{e2e (Playwright), oracle (spreadsheet values), fixtures (golden-master inputs)}
.github/workflows/{ci.yml, data-update.yml}
```

### Module contract
```ts
// src/modules/types.ts
export interface SiteModule {
  id: string;                          // 'power-law' → route /power-law/, data dir data/modules/power-law/
  title: string; summary: string;
  status: 'live' | 'draft';            // draft modules build but aren't linked in nav
  reads: DatasetId[];                  // shared datasets: 'prices' | 'halvings' | ...
  build?: (ctx: BuildContext) => void;  // optional pipeline hook; may write only data/modules/<id>/
}
export interface BuildContext {
  asOf: UtcDate;                       // hooks must not read data after it (load() cuts to it; depcruise bars module code outside the page, ui/ and tests/ from data/ and Node core)
  mode: 'live' | 'reconstruct';        // daily run, or rebuilding a past day
  load: <D extends DatasetId>(id: D) => Datasets[D];   // truncated to asOf; only ids listed in reads
  readJson: (relPath: string) => unknown;              // the module's own files; undefined if missing
  list: (relDir: string) => string[];                  // file names in one of its own directories, sorted
  writeJson: (relPath: string, value: unknown) => boolean;  // stable-stringified, returns changed?
}
```

**Import rules** (dependency-cruiser, run in CI):

- `src/lib` imports nothing from modules.
- A module imports `src/lib/**`, its own folder, and other modules' `public.ts` only.
- `pipeline/` imports `src/lib` and each module's `module.ts`.
- Nothing imports `data/private/` (rule `no-private-data`, which also matches the raw path when the gitignored file is absent). It holds licensed data for local use only: `npm run data:private -- <metric>` writes ChartInspect metrics there. A plain file read is outside what depcruise sees, so the pipeline's code review is the guard for that.

**Single owners:**

- Prices and halvings belong to `pipeline/steps`.
- Fits, vintages and reports belong to each module's `build` hook.
- Viewer overrides live only in the URL and page memory. They never touch data.

### Model (module 1), the same code in Node and the browser
```ts
type Extreme = { kind: 'top'|'bottom'; date: string; price: number; basis: 'close'|'intraday';
                 status: 'confirmed'|'provisional'|'excluded'; source: 'detected'|'override' };
type FitParams = { nFair: number; AFair: number; topP: number; topC: number; botP: number; botC: number };
// Owner change 2026-12-07 (standing S6): each gap gains a log slope, 0 when absent, so a line can be its own power law
// (the Traditional preset, Bitbo's resistance). ln Top = ln Fair + topC·t^−topP + topS·ln t; ln Bottom = ln Fair − botC·t^−botP + botS·ln t.
type Params = FitParams & { topS?: number; botS?: number };
type Anchor = 'latest' | 'ls' | { blend: number };
detectExtremes(prices: PriceRow[], halvingDates: UtcDate[], cfg: ExtremesConfig, asOf: UtcDate): Extreme[]
fit(extremes: Extreme[], opts: { anchor: Anchor }): Params        // spec algorithm, RESEARCH §3
bands(p: Params): { fair(t), top(t), bottom(t) }
checkInvariants(p: Params, extremes: Extreme[]): Violation[]          // shown in UI, never clamped; exact for all t > 0
measureOffsets(extremes, pastHalvings): Record<Kind, OffsetRange>  // last confirmed top / confirmed bottom per cycle
projectCycles(p, halvings: FutureHalving[], offsets): Projection[] // range = halving range + offset min…max; price at the mean date
```

- **Extreme windows** are relative to the halving: tops H+300…600, bottoms H+700…1050. Halving dates are known in advance, so window bounds leak nothing about later prices into the as-of-D fits.
- **The 2021 April top** is a configured override. The 2011 cycle and Mar 2020 are configured exclusions.
- **Status:** an extreme is `provisional` until its window closes.
- **Provisional low:** the minimum of Bitstamp daily **lows** in the bottom window so far, so it is intraday like the prototype's $40,800 (detected as of 2026-12-05: $40,782.16 on 2026-12-05), and marked `basis: 'intraday'`. *(Refined 2026-12-06: "in the bottom window" replaces "since the cycle top"; same day here, and the same window rule as confirmed bottoms.)* Confirmed extremes use Coin Metrics closes. *(Changed 2026-12-06, chart-live L1, owner's decision: every extreme, the provisional low included, is a daily close; the provisional low as of 2026-12-05 is the $42,835 close. `intraday` stays in the type only so old records validate. See docs/plan/chart-live/DESIGN.md.)*
- **Anchor default:** `latest` (RESEARCH §4).
- **Projections:** a date range from the min to max of measured offsets over confirmed cycles, a marker at the mean, and a "Prototype" preset that restores +500/+830.

### Data pipeline (daily, `data-update.yml`, cron `17 1 * * *`, retry run `17 7 * * *`)

1. **Fetch prices.** Coin Metrics `PriceUSD`: full history every run (one request, catches revisions). Bitstamp OHLC: full history when the file has no lows yet (backfill), otherwise the last 30 days, for daily lows and as a fallback. Drop the unfinished current UTC day. *(Refined 2026-12-05 during phase 1: replaces "30 days + Sunday full refetch"; simpler and derived from file state.)* *(Changed 2026-12-06, chart-live L5: the closes file keeps no lows. Bitstamp's last 30 days serve the cross-check and fallback closes; its full candles go to `btc-ohlc.json`, backfilled on a first run and then the last 30 days. An OHLC failure only warns.)*
2. **Fallback.** For any day Coin Metrics lacks but Bitstamp has, use Bitstamp's close with `src:'bitstamp'`. The next Coin Metrics success replaces it.
3. **Cross-check.** Flag any day where Coin Metrics and Bitstamp differ by more than 3% (that threshold would have caught Coinbase's 2026-11-13 error). The check applies only to days in the last 30 days that are new or still Bitstamp-sourced, so history (including the first backfill, where 153 days from 2011–2021 differ by more than 3%) isn't re-judged against Bitstamp. Separately, a Coin Metrics revision of more than 3% to any stored Coin Metrics close is flagged, however old (accepted by the operator 2026-12-05).
4. **Halvings.** Past halvings are fixed. The next three estimates use the last block mined before 00:00 UTC today as the anchor (so a same-day re-run is identical) and the average block time over the 52,416 blocks before it; range ±3% of the remaining time, minimum 7 days (RESEARCH §2: ±2 weeks for 2028, ±1–2 months for 2032). *(Refined 2026-12-05 during phase 1.)*
5. **Validate** every file against its schema and the contract (Ajv).
6. **Run module build hooks.** Power-law: detect, fit, write a vintage only if params or extremes changed; recompute validation only on change.
7. **Commit only if `git diff` is non-empty**, then POST the Vercel deploy hook (stored in the `VERCEL_DEPLOY_HOOK` secret).

**Idempotency:** files are written with a stable stringify, and `meta.fetchedAt` / `dataHash` update only when rows change. So a re-run on the same day produces byte-identical files and no commit.

**Failure paths:**

- Coin Metrics down: Bitstamp-filled rows are committed with their source marked.
- Both sources down: the job fails, nothing is committed, and GitHub emails you. The site keeps its last data and shows a "data as of" date. A staleness notice appears if the data is more than 3 days old (computed client-side).
- Deploy hook fails: the workflow fails. The data is committed and goes out with the next deploy.

**Data contract (JSON Schema plus a contract script):**

- Every file has `schemaVersion`, `fetchedAt`, `dataHash` and its source credit (prices: a `sources` array with licences; halvings: `source`). Prices also carry `cutoff`: "close = price at 00:00 UTC after the date". Halvings have no cutoff (block timestamps are exact).
- Prices: dates sorted and unique, no gaps from 2010-07-18 on, every value above 0.
- Outliers: a day whose log return exceeds 0.2 in absolute value and reverses by more than 0.2 the next day fails, except days on an allow-list (the 5 historical ones found in research). Log returns, not percentages: a plain ±20% rule would also fail 2011-08-06 and the 2015-01-14 cycle bottom.
- A cross-check trip fails the whole price update (nothing is written) until the day is fixed upstream or added to the allow-list.
- Stale Bitstamp days with zero volume are not used for lows before 2015. *(No longer applies: since chart-live L1 the model uses closes only and the price file keeps no lows.)*

**Vintages:** `vintages/<year>.json` is `{schemaVersion, dataset, year, vintages}`, where `vintages` is an append-only array of `{asOf, kind:'live'|'reconstructed', anchor, params, extremes}`. An entry is appended only when anchor, params or extremes differ from the latest stored one; no vintage exists before the fit has 2 tops and 2 bottoms (2018-06-09 on the real data). "What the model said on date D" is the latest entry with `asOf` ≤ D.

- History back to 2015 is **reconstructed** once, by running the build hook as-of each date with `load()` truncated to that date (no look-ahead). Reconstructed vintages are labelled as such.
- The backtester (module 4) will read vintages, never the latest fit.

### Module 1 page

- **Chart:** Chart.js 4, tree-shaken, using `lib/chart`. The price line is coloured by comparing each close to the bands at its own date: orange above top, blue below bottom, gray between, with no fudge factor. It is gray before 2013, with markers for the excluded 2011 points.
- **Style (operator decision, 2026-12-06):** the prototype look plus light polish: a legend grouped into Price, Lines and Markers, small year labels on the markers, and a styled tooltip.
- **Markers:** confirmed tops and bottoms are filled; the provisional low is hollow and labelled "provisional". A breach marker shows the first close above the top line in each cycle. Projected markers are hollow, with a date-range whisker.
- **Lines:** dashed outside the fitted range, out to 2050. There are no shaded date boxes.
- **Tooltip:** the shared `dateTooltip` plugin from the spike. It matches every series by date, shows each series once, and snaps to the nearest price date inside the price range (±0.5 day). Pointing at a marker (within 8 px of its centre, in both directions) takes the marker's date, so its row can be read where a pixel spans weeks. A tap keeps the tooltip after the finger lifts, and a dragging finger moves it; the canvas sets `touch-action: pan-y` so a sideways drag reads the chart rather than panning the page (QA fixes, 2026-12-06).
- **Year ticks:** 16 on a chart 960 px or wider, 7 below that, 5 below 350 px (QA fix 2026-12-06: at the old 600 px plot switch, labels touched; tiers now go by chart width, since the plot width depends on the labels). Price formatting uses 2 decimals below $100 and 1 below $1,000.
- **Controls:**
  - Six number inputs plus the anchor select. Changing the anchor recomputes `botC` from the fitted extremes.
  - Presets: "Latest fit" (the default) and "Prototype (5 Dec 2026)".
  - Reset, and an uncertainty toggle (off by default) that draws the bootstrap p5 and p95 of the top and bottom lines as dotted lines, with no fill; the tooltip adds the p5–p95 range, and a short note under the chart gives the share of invalid draws (operator decision, 2026-12-06).
  - Settings are kept in the URL query, so a link reproduces the view.
  - Invariant violations show as warnings, not clamps.
- **Below the chart:**
  - fit date and data date;
  - a provisional-low note;
  - a validation summary linking to `/power-law/validation/` (walk-forward and leave-one-cycle-out tables, rendered from `validation.json`);
  - the data credit (Coin Metrics, CC BY-NC 4.0).

## Accepted deviations

- 2026-12-05, phase 1: Coin Metrics fetched in full every run; halving estimate anchored to the last block before 00:00 UTC. Refinements by the builder within the approved design; **accepted by the operator 2026-12-06**.
- 2026-12-05, phase 1: the cross-check window is the last 30 days. The first backfill counted every day as new and flagged 153 historical days (96 in 2011); the design intent was to judge newly published days only. **Accepted by the operator 2026-12-06**.
- 2026-12-05, phase 1: Coin Metrics revisions of more than 3% to stored closes are flagged and stop the update until allow-listed. Found by phase 1 QA; **accepted by the operator 2026-12-05**.
- 2026-12-06, phase 2: `checkInvariants` takes no t range. The gap term C·t^−p has the sign of C for every t > 0 and shrinks to 0 only when p > 0, so the crossing and convergence checks are exact for all t; the top check uses each top's own date. **Accepted by the operator 2026-12-06**.
- 2026-12-07, standing S6 (owner): with a gap slope (topS or botS not 0) the gap's sign can change with t, so `checkInvariants` samples t monthly from 2010 to 2100 for the year a line meets fair, and the convergence check applies only without a slope.
- 2026-12-06, phase 2: the provisional low is the lowest Bitstamp intraday low **inside the bottom window** (H+700 onward), not "since the cycle top". This is a behaviour change: a low between the cycle top and H+700 is ignored. On today's data both rules pick 2026-12-05. Chosen so provisional and confirmed bottoms use the same window. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 2: signatures. `detectExtremes` takes halving dates (`UtcDate[]`) instead of halving records; `measureOffsets(extremes, pastHalvings)` is new (it turns confirmed extremes into the offset ranges `projectCycles` needs, and throws when a kind has no confirmed extreme yet); `fit` rejects a blend outside 0…1. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 2: layout. `src/modules/power-law/config/prototype.json` holds the prototype's parameters, +500/+830 offsets and six assumed halving dates, shared by the golden master and the Prototype preset; `tests/fixtures/` holds the golden-master inputs. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 3: module contract. The hook and `BuildContext` are synchronous (every step is local file work, and sync keeps the as-of cut and write order obvious); the context gains `mode` (live or reconstruct), `readJson` and `list` (a hook needs its own earlier vintages, across all year files, to append only on change and refuse an earlier asOf); `load` refuses a dataset the manifest doesn't list in `reads`; a path that is empty, `.`, ends in a separator, is absolute or climbs out with `..` is refused. Two depcruise rules (`hooks-read-through-load`, `hooks-use-no-node-core`) stop every module file except `Page.astro`, `ui/` and `tests/` from importing `data/` or Node core, so `load()` is the hook's only way in. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 3: vintages. No `inputsHash`: a vintage is appended when anchor, params or extremes differ from the latest stored one, which is the change the design cares about, and a hash of the inputs would change on every new price day. Each year file wraps the array in `{schemaVersion, dataset, year}` like the other data files. Dates before the fit has 2 tops and 2 bottoms (before 2018-06-09 on the real data) get no vintage, so "the model on date D" is undefined before then. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 3: `npm run build:modules` (`node pipeline/cli.ts build`) runs every hook live as of the last priced day; `npm run data:update` runs it after validation. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 3: reconstruction uses today's `config/extremes.json` for every past day, so the configured override (2021-04-13 top) and exclusions are hindsight that a live run on those days would not have had. Price data has no look-ahead (each day is cut at its asOf), but the configuration does. Reconstructed vintages are labelled `reconstructed` for this reason. The no-look-ahead test refits only `reconstructed` entries from the current price file (live entries were fitted on the prices of their day, which later revisions may change). If a Coin Metrics revision of an old extreme ever makes it fail, the reconstructed entries are stale: regenerate them in a scratch root with `npm run reconstruct:vintages -- <scratch dir>`, and splice them in ahead of the live entries by hand; never delete the vintages folder, which holds live history. No tool for the splice exists yet. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 3: `writeData` retries the rename for up to about 5 s on EPERM, EACCES or EBUSY. On this Windows machine reconstruction rewrites the same year file many times a second, and a scanner or sync client briefly holds it. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 3: `validation.json` and (3.5) `bootstrap.json` are recomputed on every live run, not only on change, and carry `modelAsOf` (the vintage they describe) instead of a run date, so an unchanged model leaves them byte-identical. Validation adds walk-forward top errors and halving-offset date errors in both schemes; a fold whose training set can't be fitted is listed under `skipped` with the reason, and a summary with no scored folds is `null`. `measureOffsets` now delegates to a per-kind `offsetRange`. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 3: `bootstrap.json` is evaluated on the first day of each quarter from 2013 to 2050 (152 points), with 20,000 draws, seed 20261205 and anchor `latest`. It reports `invalid` draws (fewer than 2 distinct tops or bottoms, or a fit error), which are left out, and `divergent` draws (a gap exponent ≤ 0), which are kept and counted; on today's data there are 291 invalid and 0 divergent. A live run takes about 3 s, and the unit suite about 16 s because the hook tests run it. **Accepted by the operator 2026-12-06**.
- 2026-12-06, phase 3: no JSON Schemas yet for the module outputs (`vintages`, `validation`, `bootstrap`), which DESIGN's layout lists under `data/schema/`. Their shapes are TypeScript types in `model/` and are pinned by tests; `validate:data` still checks only prices and halvings. Proposed: add the schemas in phase 4, when the page starts reading these files (CHECKLIST item 4.7). **Accepted by the operator 2026-12-06**. Resolved in 4.7 (2026-12-06): the three schemas exist and `validate:data` checks the files.
- 2026-12-08, redesign R4.6–R4.7: the uncertainty toggle is removed (owner: buggy), and the build no longer writes `bootstrap.json` (owner: "Yes, remove it"). Its schema, check, stats helpers (`quantile`, `bootstrap`) and tests are gone.
- 2026-12-07, owner change: the percentile module is retired. Its readout is the "Where Bitcoin stands" section of /power-law/ (`power-law/model/standing.ts`, `ui/standing.ts`), ranked by place in the band on the current settings and recomputed in the browser; `/percentile/` redirects to `/power-law/#standing`. See `docs/plan/standing/DESIGN.md`. **Requested by the operator 2026-12-07**.
