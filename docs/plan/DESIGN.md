# Design: Bitcoin research site, module 1 (power-law bands)

**Status:** approved 2026-12-05 · Sources: [PROMPT.md](PROMPT.md), [RESEARCH.md](RESEARCH.md) · Architecture also in [ARCHITECTURE.md](ARCHITECTURE.md)

## Context

[PROMPT.md](PROMPT.md) asks for a static, private-repo research site whose first module rebuilds the v2 power-law band prototype as a tested, fitted, daily-updated model. Later tools must plug into the same data layer. Step 1 research ([RESEARCH.md](RESEARCH.md)) settled the data source, halvings, fit reproduction, anchoring, uncertainty, chart library and hosting. The repo is empty apart from `docs/plan/`. No ARCHITECTURE.md exists yet; this plan's architecture section becomes `docs/plan/ARCHITECTURE.md` when building starts.

**Your decisions (asked 2026-12-05):**

| Decision | Choice |
|---|---|
| Visibility | Private now, public later. Build public-ready from day one: licence credit, disclaimer, no restricted data committed |
| Host | Stay on GitHub Free → **Vercel Hobby**, with the workflow calling a **deploy hook** |
| Curve defaults | **Latest fit**, plus a one-click "Prototype (5 Dec 2026)" preset and a "Traditional" preset (owner change 2026-12-07: a long-term power law, fair = 10^-17.016 x days since 2009-01-03 ^ 5.845, support 0.35x fair and its own resistance power law, standing S6; the label names no source, by owner request; sources in `src/modules/power-law/config/traditional.json`) |
| Uncertainty | **Toggle, off by default** (cycle bootstrap) |
| Next modules | 2) percentile "how many days were better or worse than now", 3) CAGR calculator, 4) cycle backtester, 5) on-chain charts. Leveraged-ETF simulator dropped for now |
| Style | Prototype look now, design pass after module 1. For phase 4: the prototype look plus light polish (grouped legend, small marker labels, a styled tooltip), decided 2026-12-06 |
| Spending | None (`*.vercel.app`, free sources only) |
| Disclaimer | Footer on every page, plus "fitted envelope, not a forecast" wording near projections |

**What follows from those decisions:**

- **The site is publicly reachable (confirmed 2026-12-05, phase 0.6).** Vercel project `bitcoin-site` has Vercel Authentication set to `all_except_custom_domains`. The production domain **https://bitcoin-site-one.vercel.app** answers 200 to a logged-out request. Every other URL (`bitcoin-site-mahabdulkhaliq.vercel.app`, `bitcoin-site-git-main-…`, per-deployment URLs) redirects to Vercel SSO. So the site is "unlisted": `noindex` meta and `robots.txt` disallow, both verified live.
- **Deploys per data commit (observed in phase 0.5):** a `github-actions[bot]` commit to the private personal repo *does* trigger Vercel's Git deploy, and the deploy hook triggers a second production build of the same commit. Both are kept (2 of the 100/day Hobby deploys): Git as the normal path, the hook as the documented fallback.
- **ChartInspect:** its terms allow personal/internal use only, forbid redistributing raw data, and say keys must stay server-side. A public URL counts as display. So module 2 v1 uses only our own price data. ChartInspect becomes an optional **local-only** source: its key goes in `.env`, its output is gitignored and never deployed. Using it on the site is gated on written permission from ChartInspect. Its Pro allowance (20k requests/day, 10k points per request) easily covers a daily fetch.

## Architecture

### Shape chosen (and the alternative)

- **A (chosen): one Astro static site**, organised as `src/lib` (shared, framework-free TypeScript), `src/modules/<id>/` (self-contained modules) and `pipeline/` (Node build-time jobs). Module boundaries are enforced by a **dependency-cruiser** rule in CI.
- **B (rejected): npm workspaces**, with one package per module plus a Vite multi-page app. It gives the same boundaries, enforced by package.json, but costs more config and duplicates the page shell. A lint rule gives the same guarantee for less.

**Why Astro over plain Vite multi-page:** a shared layout plus one page per module is Astro's core feature (layouts, file routing, zero JavaScript by default, charts as islands). Plain Vite would need a templating plugin to share the shell. The choice isn't close, so no spike. Output is static (`output: 'static'`), which Vercel and GitHub Pages both serve, so moving to Pages later changes nothing.

### Repository layout
```
data/                                    ← committed data layer (the only state the pipeline owns)
  schema/{prices,halvings,vintages,validation,bootstrap}.schema.json   (module-output schemas: CHECKLIST 4.7)
  prices/btc-usd.json                    daily closes, cutoff 00:00 UTC next day (schema v2: [date, close, src])
  prices/btc-ohlc.json                   Bitstamp daily candles [date, open, high, low, close] from 2011-08-18, for the candle view
  chain/halvings.json                    past halvings from block timestamps + future estimates with ranges
  modules/power-law/
    vintages/<year>.json                 fit snapshots, appended only when params/extremes change
    validation.json                      walk-forward + LOCO report
    bootstrap.json                       cycle-bootstrap percentile bands, invalid-draw share
pipeline/
  sources/{coinmetrics,bitstamp,mempool}.ts   one fetcher per source → common Row type
  steps/{update-prices,update-halvings,validate,run-modules}.ts
  cli.ts                                 `npm run data:update` = all steps, idempotent
src/
  lib/
    time.ts                              GENESIS, tOf(date), dateOf(t), UTC-day helpers
    stats/{ols,quantile,rng,bootstrap}.ts
    data/{types.ts (generated from schema), load.ts}
    chart/{setup.ts (tree-shaken Chart.js), theme.ts, dateTooltip.ts, yearTicks.ts, format.ts}
  layouts/Base.astro                     header, nav built from the module registry, footer (disclaimer + CC BY-NC credit)
  modules/
    registry.ts                          list of SiteModule manifests
    power-law/
      module.ts                          manifest
      public.ts                          the only cross-module import surface (bands(), loadLatestFit())
      model/{extremes,fit,bands,invariants,project}.ts   pure, shared by pipeline and browser
      build.ts                           pipeline hook: detect → fit → vintage → validation → bootstrap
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
6. **Run module build hooks.** Power-law: detect, fit, write a vintage only if params or extremes changed; recompute validation and bootstrap on every live run with a seeded RNG, dated by the vintage they describe, so an unchanged model leaves them byte-identical.
7. **Test and build:** `npm test` and `npm run build` must pass before anything is committed.
8. **Commit only if `git status --porcelain -- data` is non-empty** (so a new vintage year file counts), then POST the Vercel deploy hook (stored in the `VERCEL_DEPLOY_HOOK` secret). *(Refined 2026-12-06 in phase 5.)*

**Idempotency:** files are written with a stable stringify, and `meta.fetchedAt` / `dataHash` update only when rows change. So a re-run on the same day produces byte-identical files and no commit.

**Failure paths:**

- Coin Metrics down: Bitstamp-filled rows are committed with their source marked.
- Both sources down: the job fails, nothing is committed, and GitHub emails you. The site keeps its last data and shows a "data as of" date. A staleness notice appears if the data is more than 3 days old (computed client-side).
- Deploy hook fails: the workflow fails. The data is committed and goes out with the next deploy.
- Halvings source (mempool.space) down: the stored halvings.json is kept with a warning and the price update goes ahead (past halvings are fixed; the forecast moves by hours a day). With no stored file, or once the kept forecast is more than 7 days old, the run fails, so a long outage or an API change is reported.
- Main moved during the run: the data commit's push is rejected (no rebase onto untested code); the next scheduled run tests and commits on top.
- Rehearsal: `FORCE_FAIL=coinmetrics`, `bitstamp`, `mempool` or a comma-separated mix makes those sources fail on purpose, locally or through the workflow's `force_fail` dispatch input; an unknown name is an error. The staleness notice is in the shared layout, so every page shows it. *(Added 2026-12-06 in phase 5.)*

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
- **Markers:** confirmed tops and bottoms are filled; the provisional low is hollow and labelled "provisional". A breach marker shows the first close above the top line in each cycle. Projected markers are hollow, with a date-range whisker.
- **Lines:** dashed outside the fitted range, out to 2050. There are no shaded date boxes.
- **Tooltip:** the shared `dateTooltip` plugin from the spike. It matches every series by date, shows each series once, and snaps to the nearest price date inside the price range (±0.5 day). Pointing at a marker (within 8 px of its centre, in both directions) takes the marker's date, so its row can be read where a pixel spans weeks. A tap keeps the tooltip after the finger lifts, and a dragging finger moves it; the canvas sets `touch-action: pan-y` so a sideways drag reads the chart rather than panning the page (QA fixes, 2026-12-06).
- **Year ticks:** 16 on a chart 960 px or wider, 7 below that, 5 below 350 px (QA fix 2026-12-06: at the old 600 px plot switch, labels touched; tiers now go by chart width, since the plot width depends on the labels). Price formatting uses 2 decimals below $100 and 1 below $1,000.
- **Controls:**
  - Six number inputs plus the anchor select. Changing the anchor recomputes `botC` from the fitted extremes.
  - Presets: "Latest fit" (the default), "Prototype (5 Dec 2026)" and a "Traditional" preset (owner change 2026-12-07: a long-term power law, fair = 10^-17.016 x days since 2009-01-03 ^ 5.845, support 0.35x fair and its own resistance power law, standing S6; the label names no source, by owner request; sources in `src/modules/power-law/config/traditional.json`). Its zero gap exponents and its top line above the 2021 and 2025 tops break the invariants by design, so the warnings are hidden while it is selected (owner, 2026-12-07); any edit makes the view Custom and shows them. A preset change keeps the uncertainty setting; Reset returns to the latest fit with uncertainty off. Arrow keys nudge a param by 1% of its value; any typed value is valid. A link can name only an offered anchor.
  - Reset, and an uncertainty toggle (off by default) that draws the bootstrap p5 and p95 of the top and bottom lines as dotted lines, with no fill; the tooltip adds the p5–p95 range, and a short note under the chart gives the share of invalid draws (operator decision, 2026-12-06).
  - Settings are kept in the URL query, so a link reproduces the view.
  - Invariant violations show as warnings, not clamps.
- **Below the chart:**
  - fit date and data date;
  - a provisional-low note;
  - a validation summary linking to `/power-law/validation/` (walk-forward and leave-one-cycle-out tables, rendered from `validation.json`);
  - the data credit (Coin Metrics, CC BY-NC 4.0).

## Phases (each ends in a checkable state)

| Phase | Work | Done when |
|---|---|---|
| **0 Scaffold + deploy proof** | Astro + TS strict, ESLint, dependency-cruiser rules, Vitest, Playwright (Chromium in CI, msedge locally), `ci.yml`. Private GitHub repo, Vercel Hobby project, deploy hook secret, `data-update.yml` stub that writes a file from an input value, commits only if it changed, then calls the hook | Hello page live on `*.vercel.app` from the private repo; a `workflow_dispatch` run of the stub produces a new production deploy; a second run with no change makes no commit; the production URL's public/protected status is recorded |
| **1 Data layer** | Sources, `update-prices`, `update-halvings`, schemas, contract script, initial backfill commit | `npm run data:update` twice in a row leaves `git status` clean the second time; `npm run validate:data` passes; contract tests catch injected gap, unsorted, duplicate, spike, bad schema version; simulated Coin Metrics outage yields Bitstamp-marked rows |
| **2 Model core** | `lib/time`, `lib/stats`, `model/*`, extremes config | Golden master: the fixture (unrounded Coin Metrics closes + 40,800) reproduces the README params within 1e-9 relative (bottom params within 1e-4) and the reference values within $1; property tests (fast-check) for: top/bottom never cross fair, convergence as t grows, every included top on or above the top line, refit determinism; detection on the real data finds the spec's extremes |
| **2b Spreadsheet oracle** | A Google Sheet (via the Sheets connector) with LINEST for the fair line and both gap exponents from the same 9 extremes; its values are exported to `tests/oracle/expected.json` with the sheet URL | An oracle test passes: our fit matches the sheet within 1e-9 |
| **3 Vintages + validation** | `build.ts`, reconstruction script, walk-forward/LOCO report, cycle bootstrap | Reconstructed vintages exist; a test asserts that no vintage depends on data after its `asOf` (refit using `load(asOf)` = stored); `validation.json` reproduces RESEARCH §4 numbers; bootstrap is deterministic (same seed, same file) |
| **4 Module 1 UI** | Page, chart, controls, URL state, presets, uncertainty toggle, validation page, layout, footer, credits, noindex | Playwright suite (ported from the spike): the 3 chart rules, colour regions at known dates, presets restore exact params, URL round-trip, an invariant warning appears for a crossing setting, dark mode, 375 px with no overflow; Lighthouse accessibility ≥ 95 |
| **5 Daily automation live** | Real `data-update.yml`, failure handling, staleness notice | Two consecutive scheduled runs: one commits and deploys, the identical re-run is a no-op; a forced source failure shows the documented behaviour |
| **6 Module 2: percentile** *(Owner change, 2026-12-07: retired as a page. Its era split moved into `power-law/model/standing.ts`, and the readout became the "Where Bitcoin stands" section of /power-law/, ranked by place in the band on the current settings. See [standing/DESIGN.md](standing/DESIGN.md). `/percentile/` redirects there.)* | `src/modules/percentile/`: share of days with a close above/below today's, percentile bands by era, and the same position relative to power-law fair (via `power-law/public.ts`); ChartInspect optional local-only adapter (gitignored output) | Module appears in nav from its manifest alone; dependency-cruiser passes; tests with fixed data |
| **Later** | 7) CAGR calculator (uses `public.ts` paths); 8) cycle backtester (reads vintages, fees and slippage, no look-ahead test); 9) on-chain charts (Coin Metrics community metrics first); a design pass | Outlined only; each gets its own plan |

## Testing summary

| Layer | Tool | Gate |
|---|---|---|
| Golden master | Vitest, fixture pinned to 2026-12-05 | CI |
| Properties | fast-check | CI |
| Spreadsheet oracle | Google Sheet → `expected.json` | CI compares; refreshed by hand |
| Data contract | Ajv + contract script | CI + every pipeline run |
| No look-ahead | as-of refit test on vintages | CI |
| Walk-forward report | generated file + determinism test | CI |
| Chart rules | Playwright | CI |
| Boundaries | dependency-cruiser | CI |

## Process after approval (from your global CLAUDE.md)

Before any code:

1. Save this as `docs/plan/DESIGN.md`, with the architecture section also saved as `docs/plan/ARCHITECTURE.md`.
2. Write `docs/plan/CHECKLIST.md`: the phases above as ticked items, each with a "Done when" line.
3. Write `docs/plan/QA.md`.

Then build one item at a time. When every item is ticked, run the `qa-reviewer` subagent against `QA.md`.

## Verification (end to end)

1. `npm ci && npm run data:update && npm run validate:data && npm test && npm run build && npx playwright test`, all green.
2. `npm run data:update` again: `git status` is clean.
3. Open the deployed `*.vercel.app/power-law/`:
   - It shows the latest fit.
   - The "Prototype (5 Dec 2026)" preset gives fair $107,774 on 2026-12-05, the projected top ≈ $302,661 and the projected bottom ≈ $101,887.
   - Hovering 2017-12-16 shows the 2017 top, price $19,641, and all three lines, each once.
4. Trigger `data-update.yml` manually: one commit and one deploy if the data changed, none if it didn't.
5. Independent QA in a fresh session: `Run QA: follow docs/plan/QA.md against DESIGN.md and report every gap.`
