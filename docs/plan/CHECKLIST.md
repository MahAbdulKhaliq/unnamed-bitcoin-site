# Checklist

Built from [DESIGN.md](DESIGN.md). Tick an item only once its **Done when** has actually been verified. If the design changes, update DESIGN.md and ARCHITECTURE.md first. Note any skipped or stubbed work inline.

## Phase 0: Scaffold and deploy proof

- [x] **0.1 Project scaffold.** Files: `package.json`, `astro.config.mjs` (`output:'static'`), `tsconfig.json` (strict), `.gitignore` (`.env`, `data/private/`, `node_modules`, `dist`), `src/pages/index.astro`.
  Done when: `npm ci && npm run build` succeeds, and `dist/index.html` exists.
- [x] **0.2 Tooling.** ESLint, Vitest, Playwright (msedge locally, Chromium in CI), dependency-cruiser with the import rules from ARCHITECTURE.md.
  Done when: `npm run lint`, `npm test`, `npm run depcruise` and `npx playwright test` each pass on a sample test, and a deliberate `src/lib → src/modules` import makes depcruise fail.
- [x] **0.3 CI workflow** (`.github/workflows/ci.yml`): install, lint, depcruise, unit tests, build, validate data (once data exists), Playwright.
  Done when: a push shows a green CI run on GitHub.
- [x] **0.4 Private repo and Vercel Hobby project.** Create the GitHub repo (private, personal account), link the Vercel project, create the deploy hook, and store it as the `VERCEL_DEPLOY_HOOK` repo secret. *Needs your OK and your Vercel login.*
  Done when: the hello page is live on `*.vercel.app`.
- [x] **0.5 Deploy-proof workflow stub** (`data-update.yml`): `workflow_dispatch` plus schedule. It writes `data/_probe.json` from an input value, commits only if `git diff` is non-empty, then POSTs the hook.
  Done when: run 1 (new value) gives a commit plus a new production deploy (visible in Vercel), and run 2 (same value) gives no commit and no hook call.
- [x] **0.6 Public-or-protected check.** Open the production URL in a logged-out browser and record in DESIGN.md whether it is reachable. Add a `noindex` meta tag and a `robots.txt` that disallows everything.
  Done when: the finding is recorded and `curl <url>/robots.txt` shows `Disallow: /`. *Result: production domain bitcoin-site-one.vercel.app is public; all other URLs are SSO-protected (DESIGN.md).*

## Phase 1: Data layer

- [x] **1.1 Shared time helpers** (`src/lib/time.ts`): GENESIS (2009-01-03 UTC), `tOf`, `dateOf`, `addDays`, `utcToday`.
  Done when: unit tests pass, including `tOf('2026-12-05') === 6545`.
- [x] **1.2 Schemas** (`data/schema/*.schema.json`) and types generated into `src/lib/data/types.ts`.
  Done when: the schemas compile in Ajv, and `npm run gen:types` output is committed and stable (re-running it gives no diff). *Vintages, validation and bootstrap schemas were deferred to phase 4 (item 4.7), accepted by the operator 2026-12-06.*
- [x] **1.3 Sources** (`pipeline/sources/{coinmetrics,bitstamp,mempool}.ts`), each mapping to a common `Row`, with retries and drop-today.
  Done when: unit tests with recorded fixtures pass, including that today's unfinished candle is dropped.
- [x] **1.4 `update-prices`**: Coin Metrics as primary (full history each run), Bitstamp close fallback (`src` marked), Bitstamp `low` column (full backfill, then the last 30 days), a >3% cross-check, stable stringify, and `fetchedAt`/`dataHash` updated only on change.
  Done when: a simulated Coin Metrics outage gives Bitstamp-marked rows, which a later Coin Metrics success replaces; the cross-check flags an injected 6% error.
- [x] **1.5 `update-halvings`**: past halvings from block timestamps (210k–840k), and the next three estimated at the last-year block rate with a ± range.
  Done when: `data/chain/halvings.json` lists 2012-11-28, 2016-07-09, 2020-05-11 and 2024-04-20, and a 1,050,000 estimate within 2028-04-05…2028-04-20. (Verified 2026-12-05 on a live run of the step: four past dates match, 1,050,000 → 2028-04-14, range 03-30…04-29; same-day rerun unchanged. The committed file lands with the 1.7 backfill.)
- [x] **1.6 Contract script** (`pipeline/steps/validate.ts`, `npm run validate:data`): schema, sorted, unique, no gaps, >0, spike rule with an allow-list, required meta fields.
  Done when: tests for an injected gap, unsorted rows, a duplicate, a spike and a wrong `schemaVersion` each fail validation, and the real data passes. (Verified: 11 contract tests, with the spike sign rule mutation-checked; `npm run validate:data` passes on the backfilled data and runs in CI.)
- [x] **1.7 Backfill and idempotency.** `npm run data:update` writes the full history.
  Done when: running it twice leaves `git status` clean after the second run; `btc-usd.json` starts 2010-07-18 with no gaps; the commit is made. (Verified 2026-12-05: 5,984 rows 2010-07-18…2026-12-04, 0 gaps, 5,555 Bitstamp lows; second run left both files byte-identical. The backfill exposed the cross-check scope, now limited to the last 30 days; see ARCHITECTURE.md accepted deviations.)

## Phase 2: Model core

- [x] **2.1 Stats** (`src/lib/stats/{ols,quantile,rng,bootstrap}.ts`).
  Done when: OLS matches hand-computed values; the seeded RNG gives the same sequence for the same seed; QR reproduces RESEARCH §5's 2013+ q95 slope 4.453 ±0.001.
  *Verified 2026-12-06: 11 tests in `src/lib/stats/stats.test.ts`; QR on committed data to 2026-12-05 gives q95/q50/q05 slopes 4.4528/5.1992/5.6935 (2013+) and 4.8966/5.8190/5.8343 (2010+), all matching RESEARCH §5.*
- [x] **2.2 `fit`, `bands`, `checkInvariants`** (`src/modules/power-law/model/`).
  Done when: the **golden master** passes. Fixture `tests/fixtures/prototype-2026-12-05.json` holds the unrounded Coin Metrics closes from RESEARCH §3 plus 40,800. nFair, AFair, topP and topC must match within 1e-9 relative, botP and botC within 1e-4, and the reference values (fair $107,774; top 2029-09-02 $302,661; bottom 2030-07-29 $101,887) within $1.
  *Verified 2026-12-06: `src/modules/power-law/tests/golden-master.test.ts` (14 tests) and `invariants.test.ts` (5). Relative errors: nFair 2e-16, AFair 2e-14, topP 2e-14, topC 6e-14, botP 1.7e-5, botC 6.9e-5; reference values $107,773.52 / $40,800.00 / $302,660.87 / $101,887.31. Mutation-checked (topC max instead of min; a 2% on-line tolerance): both fail tests. Expected params live in `config/prototype.json`, shared with the Prototype preset.*
- [x] **2.3 Property tests** (fast-check): top never crosses fair, bottom never crosses fair, both converge as t grows, every included top is on or above the top line, a refit gives identical params; plus anchor variants (`latest`, `ls`, blend).
  Done when: all pass with ≥ 500 runs each, and `checkInvariants` reports a violation for a hand-made crossing parameter set.
  *Verified 2026-12-06: `tests/properties.test.ts`, 9 properties at 500 runs over generated cycle histories (true power law, converging gaps, ±60-day jitter, ±10% log-gap noise) under every anchor, plus 2 properties checking `checkInvariants` against sampled lines for arbitrary parameters; stable over 3 seeds. Hand-made crossing sets in `invariants.test.ts`. The order-independence property found that input order changed the fit's last bits: `fit` now sorts points by t. Mutation-checked: topC as a mean, and an inverted blend, each fail. Limit: convergence is a property of plausible histories only; `fit` cannot guarantee p > 0 for arbitrary extremes (RESEARCH §5 bootstrap tails), which `checkInvariants` reports.*
- [x] **2.4 Extremes detection** (`model/extremes.ts` + `config/extremes.json`): halving-relative windows, the 2021-04-13 override, the 2011 and Mar 2020 exclusions, provisional status, and the provisional low taken from Bitstamp lows.
  Done when: on the committed data as of 2026-12-05 it returns exactly the spec's 5 tops and 4 bottoms (dates match; confirmed prices are Coin Metrics closes) and the 2026 low is `provisional`/`intraday`.
  *Verified 2026-12-06: `tests/extremes.test.ts` (10 tests). On committed data as of 2026-12-05: tops 2013-12-04, 2017-12-16, 2021-04-13 (override), 2021-11-08, 2025-10-06 and bottoms 2015-01-14, 2018-12-15, 2022-11-09 at their Coin Metrics closes; 2026-12-05 provisional/intraday at the Bitstamp low $40,782.16 (the prototype's $40,800 stays pinned in the golden-master fixture). Excluded: 2011-06-08, 2011-11-18, 2020-03-12. Synthetic tests cover open/closed windows, no look-ahead (mutation-checked), exclusions inside a window, and entries dated after asOf.*
- [x] **2.5 Projections** (`model/project.ts`): offset ranges from confirmed cycles, a mean marker, and the prototype preset (+500/+830).
  Done when: the prototype preset reproduces 2029-09-02 and 2030-07-29, and measured offsets match RESEARCH §2.
  *Verified 2026-12-06: `tests/projections.test.ts` (4 tests). The prototype preset (params, +500/+830, its six assumed halvings now in `config/prototype.json`) reproduces all 12 of the prototype's projected markers, dates exactly and prices within $1. Measured offsets as of 2026-12-05: tops min/mean/max 371/494/546, bottoms 777/859.3/912 (RESEARCH §2). Live projections combine each forecast halving's range with the offset range (2028 top: 2029-08-21, range 2029-04-05…2029-10-27). Mutation-checked (first top per cycle instead of last).*
- [x] **2.6 Spreadsheet oracle**: a Google Sheet using LINEST for the top and bottom lines and both gap regressions from the 9 extremes; values exported to `tests/oracle/expected.json` with the sheet URL.
  Done when: `oracle.test.ts` passes within 1e-9 and shares no code with `model/`.
  *Verified 2026-12-06: sheet "Power-law fit oracle (bitcoin-site, prototype 2026-12-05)" in the operator's Drive (URL in `tests/oracle/expected.json`) computes every value with LINEST and cell formulas over the 9 typed extremes. `tests/oracle/oracle.test.ts` (8 tests) passes; largest relative difference 4.9e-14 (topC). The expected values come only from the sheet; the test imports `fit` solely as the subject under test. The sheet's botP (0.472041) matches our fit, not the prototype's 0.472033, which supports RESEARCH §3: the prototype's bottom difference comes from its own script.*

## Phase 3: Vintages and validation

- [x] **3.1 Module contract and registry** (`src/modules/types.ts`, `registry.ts`, `power-law/module.ts`, `power-law/public.ts`) and `pipeline/steps/run-modules.ts`, with an as-of-truncating `load()` and a `writeJson` that reports changes.
  Done when: running the registry hook on fixture data writes only under `data/modules/power-law/`, and depcruise passes.
  *Verified 2026-12-06: `pipeline/steps/run-modules.test.ts` runs the registry's power-law hook on the committed data in a temp root and finds only `modules/power-law/vintages/2026.json`; it also checks the as-of cut, refused `..`/absolute/drive paths, `reads` enforcement and change reporting. depcruise: no violations.*
- [x] **3.2 Live vintages**: append only when params or extremes change.
  Done when: two runs on the same data append nothing the second time; a changed provisional low appends one entry.
  *Verified 2026-12-06: tests in `run-modules.test.ts` (second run writes nothing; a lower 2026-12-05 low appends exactly one entry with a new botC, and a repeat appends nothing). `npm run build:modules` twice on the real data: first writes, second prints "unchanged".*
- [x] **3.3 Reconstruction** (`npm run reconstruct:vintages`): build as-of every date from 2015 on, marked `kind:'reconstructed'`.
  Done when: the files are committed, and a test refits 50 random vintages using `load(asOf)` and gets identical stored params (no look-ahead).
  *Decided 2026-12-06 (builder, pending operator acceptance): dates before the fit has 2 tops and 2 bottoms produce no vintage; the run starts at 2015-01-01 and the first vintage is 2018-06-09.*
  *Verified 2026-12-06: `npm run reconstruct:vintages` wrote 86 vintages (2018-06-09 to 2026-12-05) in 8.6 s, committed under `data/modules/power-law/vintages/`; a following `npm run build:modules` prints "unchanged". `pipeline/steps/reconstruct.test.ts` refits 50 shuffled vintages, plus 30 random days against `vintageOn`, from data physically cut at each asOf, and gets identical params and extremes. Mutation check: with both as-of cuts removed, the reconstruction changes and all 4 tests fail.*
- [x] **3.4 Validation report** (`validation.json`): walk-forward and leave-one-cycle-out bottom and top errors per anchor, plus halving-offset date errors.
  Done when: its numbers match RESEARCH §4 (latest WF mean |log error| 0.327 ±0.001, using the same extremes), and regenerating it gives an identical file.
  *Verified 2026-12-06: `tests/validation.test.ts` on the fixture extremes reproduces every RESEARCH §4 figure (WF latest/ls/blend 0.327/0.349/0.338; LOCO bottom errors per anchor, LOCO 0.422/0.388, blend RMSE 0.422; top LOCO −73.5/+117.5/+76.8/+57.2/−43.9%). On the detected extremes the committed file gives WF latest 0.3272. Deleting and rebuilding `validation.json` gave the same sha256 (ea637daa…), and a third run reported "unchanged". The file is dated by the vintage in force (`modelAsOf`), so a day with no model change writes nothing.*
- [x] **3.5 Bootstrap** (`bootstrap.json`): cycle bootstrap with a seeded RNG, p5/p50/p95 bands at sampled t, and the share of invalid draws.
  Done when: it is deterministic across two runs, and its 2029 top p50 is within 1% of RESEARCH §5's.
  *Verified 2026-12-06: `tests/bootstrap.test.ts` (fixture extremes, 20k draws, seed 20261205): 2029-09-02 top p5/p50/p95 $203,192 / $302,661 / $1,166,227 against RESEARCH's $203k / $303k / $1.17M; 2030-07-29 bottom p50 $101,887 (RESEARCH $102k); 291 invalid draws (1.5%; RESEARCH 339 with a different RNG). The same seed gives an equal report and another seed a different one. Deleting and rebuilding `bootstrap.json` gave the same sha256, also after switching to the sort-once `quantiles`. After phase 3 QA the committed file also samples 2029-09-02 and 2030-07-29, and a test reads the 2029 top p50 from it.*

## Phase 4: Module 1 UI

- [x] **4.1 Layout** (`Base.astro`): nav built from the registry, a footer with the disclaimer and the Coin Metrics CC BY-NC 4.0 credit, light and dark mode, `noindex`.
  Done when: a Playwright check finds the footer text on every page, and a draft module is absent from the nav.
  *Verified 2026-12-06: `tests/e2e/layout.spec.ts` checks the noindex meta, the footer disclaimer, the Coin Metrics credit and the CC BY-NC 4.0 link on `/` and `/power-law/`, that the nav lists exactly the live modules with `aria-current` on the current one, and that dark mode changes the background. `src/modules/nav.test.ts` shows a draft module is left out of the nav. `npm run build` succeeds.*
- [x] **4.2 Chart library code** (`src/lib/chart/`): tree-shaken setup, theme, `dateTooltip`, `yearTicks` (16 on desktop, 7 below 600 px; since the phase 4 QA fixes: 16 at 960 px chart width and up, 7 below, 5 below 350 px), and `format`.
  Done when: unit tests for the tick lists and formatting pass.
  *Verified 2026-12-06: `src/lib/chart/chart.test.ts` (5 tests) pins the 16 and 7 year lists, the 600 px switch, 1 January placement, price formatting (2 decimals below $100, 1 below $1,000, commas above), power-of-ten axis labels, UTC date labels, and log-distance snapping. The preview chart now uses the library, and a hover in the browser shows the date tooltip.*
- [x] **4.3 Power-law chart** (`ui/PowerLawChart.ts`): price colouring by each close's own date, dashed lines outside the fit range, markers (confirmed, provisional, excluded, breach, projected with a range whisker), and no shaded boxes.
  Done when: the Playwright chart-rule suite ported from the spike passes, and the colour at 2017-12-16 is orange, at 2018-12-15 gray or blue as the bands dictate, and before 2013 gray.
  *Verified 2026-12-06: `tests/e2e/chart-rules.spec.ts` (10 tests) ports the spike's three rules. Rule 1 hovers 7 dates (the 2013, 2017 and 2026 extremes, 2022-11-09, 2019-06-29, 2011-06-08, 2035-06-15) and, for every pixel tried, checks the title is the date under the cursor, each series appears once, the price matches the data, the three lines match `bands(params)` within 0.5%, and the cycle-top and cycle-bottom rows appear exactly on their dates. Rule 2 checks 16 year ticks at 1280 px and 7 at 375 px, each within 1 px of 1 January. Rule 3 finds no filled dataset and zero alpha at four empty probe points. `colourOn` gives orange on 2017-12-16, gray or blue on 2018-12-15 and gray before 2013. Mutation-checked: matching markers within 40 days instead of on the day fails 3 of the 7 hovers. Zones and breaches are unit-tested in `tests/zones.test.ts`. The page was checked in light and dark at 1280 px; the two 2021 tops are tagged "Apr 2021" and "Nov 2021", set apart. `ui/bare-chart.ts` is gone.*
- [x] **4.4 Controls and URL state**: six parameter inputs, the anchor select, the presets (Latest fit as default, Prototype 5 Dec 2026), reset, and the uncertainty toggle (off by default).
  Done when: Playwright confirms that the preset gives fair $107,774 on 2026-12-05, a URL round-trip restores the exact params, reset restores the latest fit, and a crossing setting shows an invariant warning with no clamping.
  *Verified 2026-12-06: tests/e2e/controls.spec.ts (6 tests, driven through the form by its labels). Default view = latest fit, uncertainty off, empty query. The Prototype preset fills the six inputs with config/prototype.json, the tooltip shows fair $107,774 on 2026-12-05, and projections switch to +500/+830 days from 2028-04-20 (top $302,661 on 2029-09-02, bottom $101,887 on 2030-07-29, each within $2). A URL round-trip (topC 123.45678901234567, anchor ls, uncertainty on) restores identical inputs, anchor, toggle and chart datasets in a new page. Changing the anchor changes botC only; Reset restores the latest fit and clears the query. topC -20 lists the invariant warning, keeps -20 in the input and draws the top line below fair. Uncertainty adds four dotted lines (p5, p95 of top and bottom, no fill), a p5–p95 row in the tooltip (log–log interpolation of the quarterly bootstrap points), and the note "291 draws (1.5%) were left out". src/modules/power-law/tests/urlState.test.ts (5 tests) pins exact round-trip and per-field fallback. Mutation-checked: clamping typed params fails the warning test. The view lives only in page memory and the query (ui/urlState.ts); ui/Controls.ts wires the form.*
- [x] **4.5 Info and validation page**: fit and data dates, the provisional-low note, "fitted envelope, not a forecast", and `/power-law/validation/` rendering `validation.json`.
  Done when: the pages render their numbers from the data files (a Playwright check compares them with the JSON).
  *Verified 2026-12-06: tests/e2e/validation.spec.ts (2 tests). The info panel under the chart shows the fit date (validation.json modelAsOf 2026-12-05), the data date (last price row), the walk-forward typical miss for the bottom (x1.39, anchor latest) and the top (x1.62), the provisional-low note and "fitted envelope, not a forecast", and its link opens /power-law/validation/. That page (ValidationPage.astro) renders every fold and summary of both schemes: bottom errors per anchor, top line and errors, halving-offset date errors, and the skipped folds; the test checks each cell against validation.json. Mutation-checked: showing the latest-anchor error in every anchor column fails it. Checked by eye at 1280 px.*
- [x] **4.6 Mobile, dark mode and accessibility.**
  Done when: at 375 px there is no horizontal overflow and a tap shows a valid tooltip; dark mode passes the tooltip rule; Lighthouse accessibility is ≥ 95.
  *Verified 2026-12-06: chart-rules rule 1 now runs its 7 dates three ways (1280 px light with the mouse, 1280 px dark with the mouse, 375 px touch with taps): 21 passing. It waits two animation frames after each move or tap, because Chart.js handles pointer events on the next frame. New tests/e2e/a11y.spec.ts: axe (WCAG 2.1 A/AA + best practice) finds no violations on /, /power-law/, /power-law/validation/ and /power-law/?u=1&topC=-20 in light and dark, and none of them overflows a 375 px screen (tables scroll inside their own wrapper). Fixes axe found: the light-mode muted grey was 3.5:1 (now #6c6b66, about 5.3:1), and the warnings list had role=alert on the ul (now a wrapping div). Lighthouse 12 accessibility on the built site (port 4329): 100 on /power-law/ and 100 on /power-law/validation/.*
- [x] **4.7 Module-output schemas** (`data/schema/{vintages,validation,bootstrap}.schema.json`), with generated types and `validate:data` checking the files in `data/modules/power-law/` (deferred from phase 3).
  Done when: `npm run validate:data` checks all three kinds of file and passes; contract tests make it fail for a vintage out of `asOf` order, a validation file missing a summary, and a bootstrap band with p5 > p50; `npm run gen:types` gives no diff on a re-run.
  *Verified 2026-12-06: data/schema/{vintages,validation,bootstrap}.schema.json (draft-07, strict Ajv, no extra properties); `npm run gen:types` adds PowerLawVintages, PowerLawValidation and PowerLawBootstrap to src/lib/data/types.ts and a re-run gives an identical file. `npm run validate:data` now checks prices, halvings, all 8 vintage year files (in year order, so asOf order holds across files), validation.json and bootstrap.json: all pass. Contract checks beyond the schemas: vintage asOf strictly increasing and inside the file's year; every validation summary counts its folds; bootstrap bands ordered p5 <= p50 <= p95, point t matching its date in increasing order, and invalidShare = invalid/total. pipeline/steps/validate.test.ts adds 10 tests on the committed files, each broken one way: a vintage out of asOf order, a file starting before the previous one ends, a vintage from another year, a bad anchor, a missing summary, a miscounted summary, a band with p5 > p50, a t off its date, swapped points and a wrong invalid share. Each fails with its named error. CI already runs gen:types with a diff check and validate:data.*

## Phase 5: Daily automation live

- [ ] **5.1 Real `data-update.yml`**: schedule `17 1 * * *` plus `17 7 * * *`; update, validate, build hooks, test; commit if changed; deploy hook; failure exits.
  Done when: one real run commits and deploys, and an immediate re-run is a no-op.
- [ ] **5.2 Failure paths**: Coin Metrics down (env flag `FORCE_FAIL=coinmetrics`), both sources down, hook failing.
  Done when: each produces the behaviour documented in DESIGN.md (checked by a test or a dry run).
- [ ] **5.3 Staleness notice**: shown when the data is more than 3 days old.
  Done when: a Playwright test with a mocked date shows the notice, and without the mock it is absent.
- [ ] **5.4 Remove** `data/_probe.json` and the stub logic.
  Done when: neither appears in `git ls-files` or the workflow.

## Phase 6: Module 2, percentile

- [ ] **6.1 `src/modules/percentile/`**: the share of days with a close above or below the latest close, percentiles by era, and the same relative to power-law fair via `power-law/public.ts`.
  Done when: unit tests on fixed data pass; the module appears in the nav from its manifest alone; depcruise passes.
- [ ] **6.2 Optional ChartInspect adapter**, local only: key in `.env`, output in gitignored `data/private/`, never deployed.
  Done when: `git check-ignore data/private/x.json` succeeds, and the production build contains no ChartInspect data (grep of `dist/`).

## Hand-off

- [ ] **H.1** All items ticked, and the `qa-reviewer` subagent has been run against [QA.md](QA.md), with its findings fixed and re-checked.
