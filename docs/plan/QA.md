# QA guide

A standalone guide for checking the build against [DESIGN.md](DESIGN.md) and [PROMPT.md](PROMPT.md). It assumes no memory of the build session. Run each check, record the result in the table at the end, and report every gap, including checks you couldn't run and why.

**Setup:** Windows with Node 22+ (`package.json` engines) (no Python or jq; use `node -e` for JSON). Clone the repo, then `npm ci`. You need the deployed URL (in the README or DESIGN.md §0.6) for the live checks.

## A. Build and tooling

1. `npm run lint && npm run depcruise && npm test && npm run build && npx playwright test`. All must pass.
2. **Boundary rule:** temporarily add `import '../modules/power-law/model/fit'` to any file in `src/lib/`, then run `npm run depcruise`. It must fail. Revert the change.
3. **Cross-module rule:** create a throwaway `src/modules/scratch/x.ts` that imports `../power-law/model/fit` directly. depcruise must fail, while importing `../power-law/public` must pass. Delete it. (The percentile module, used for this check before, was retired on 2026-12-07.)

## B. Data layer

1. `npm run validate:data` passes.
2. `data/prices/btc-usd.json`:
   - the first date is 2010-07-18 and the last is yesterday (UTC), or within the documented staleness;
   - no gaps (check with a `node -e` loop);
   - the meta has `schemaVersion`, `fetchedAt`, `dataHash` and a source credit, plus `cutoff` on prices;
   - any rows sourced from Bitstamp are marked.
3. **Idempotency:** run `npm run data:update` twice. After the second run, `git status --porcelain data/` must be empty.
4. **Contract failures:** copy the price file, then inject in turn: a removed day, two swapped rows, a duplicate date, a single-day ×2 spike, and `schemaVersion: 999`. Validation must fail for each with a clear message. (The project's tests may already do this; confirm they exist and actually assert the failure.)
5. **Fallback:** run the update with Coin Metrics forced to fail (`FORCE_FAIL=coinmetrics`, CHECKLIST 5.2; the outage unit tests in `pipeline/steps/update-prices.test.ts` and `pipeline/force-fail.test.ts` cover it too). The new rows must be marked `bitstamp`, and a normal run afterwards must replace them.
5a. **Halvings outage:** `FORCE_FAIL=mempool npm run data:update` exits 0 with a "kept the stored file" warning, prices still update, and halvings.json is unchanged. The unit test in `pipeline/steps/update-halvings.test.ts` shows the run failing once the kept forecast is over 7 days old. Restore with `git checkout -- data`.
6. **Cross-check:** inject a 6% difference between sources on a recent day. The update must flag it.
7. `data/chain/halvings.json`: block 210,000 is 2012-11-28, 420,000 is 2016-07-09, 630,000 is 2020-05-11, 840,000 is 2024-04-20. The 1,050,000 estimate is in April 2028 and carries a stated ± range.
8. No restricted data is committed: `git ls-files` shows no Coinbase, Yahoo or ChartInspect data (the adapter code in `pipeline/sources/chartinspect*.ts` is fine), and `data/private/` is gitignored.

## C. Model: reproduction (golden master)

1. The golden-master test exists and uses a fixture pinned to 2026-12-05 with **unrounded** Coin Metrics closes (2013-12-04 1134.93…, 2017-12-16 19640.51…, 2021-04-13 63445.64…, 2021-11-08 67541.76…, 2025-10-06 124824.45…, 2015-01-14 175.64…, 2018-12-15 3185.07…, 2022-11-09 15758.29…, and 40,800 for 2026-12-05).
2. Tolerances: nFair, AFair, topP and topC within 1e-9 relative of the [prototype README](prototype/README.md) values; botP and botC within 1e-4. That gap is known and explained in RESEARCH §3.
3. Reference values within $1: 2026-12-05 fair $107,774, top $165,631, bottom $40,800; 2029-09-02 top $302,661; 2030-07-29 bottom $101,887.
4. The spreadsheet oracle: `tests/oracle/expected.json` names a sheet URL, the oracle test passes, and its expected values come only from the sheet: nothing in `expected.json` is produced by `src/modules/power-law/model` (the test imports `fit` only as the subject under test).
5. **Properties:** confirm that tests exist (and pass) for: the top line never crosses fair; the bottom line never crosses fair; both converge on fair as t grows; every included top is on or above the top line; a refit gives identical params. Check that they generate inputs (fast-check) rather than using single examples.

## D. Model: validity and no look-ahead

1. `data/modules/power-law/validation.json` has walk-forward and leave-one-cycle-out results per anchor (`latest`, `ls`, blend), with price errors and date errors. The walk-forward `latest` mean |log error| is about 0.327 (RESEARCH §4) when using the prototype extremes.
2. Regenerate the validation and bootstrap files: they must be byte-identical (seeded).
3. **Look-ahead:**
   - pick 5 vintages at random;
   - refit each using only data up to its `asOf` (via the project's script or `load(asOf)`);
   - the stored params must match exactly;
   - also confirm that the extreme windows depend only on halving dates.
4. The provisional low is marked `provisional` with basis `close` (the lowest daily close in the open bottom window, since chart-live L1), and it changes when a lower close arrives (`run-modules.test.ts`).
5. Vintages: a re-run on unchanged data appends no entry, and "the model on date D" returns the latest entry with `asOf` ≤ D.

## E. Page behaviour (on the deployed site and locally)

1. `/power-law/` opens on the **latest fit**. The "Prototype (5 Dec 2026)" preset gives the reference values from C.3 (read them from the tooltip or the info panel). The "Traditional" preset gives fair = 10^-17.016 x t^5.845 (t = days since 2009-01-03), top 3.5x and bottom 0.35x fair, on any hovered day (controls.spec).
2. **Tooltip rule:**
   - hover 2017-12-16: one row each for BTC price ($19,641 or the close on that date), the top line, fair and the bottom line, plus the cycle-top marker, with no duplicates;
   - hover a date between curve samples (e.g. 2020-07-25): the line values equal the formulas at that date within 0.5%;
   - hover a future date (2035): the lines only, with no price row.
3. The x-axis labels are calendar years; Jan 1 of each labelled year sits under its label. On a 375 px viewport, about 7 labels with no overlap.
4. There are no shaded date-range boxes anywhere.
5. **Colours:** price orange above the top line, blue below the bottom, gray between. Gray before 2013. The excluded 2011 points are visibly distinct. There is a breach marker at the first close above the top line in each cycle.
6. **Projections:** dashed lines to 2050; projected tops and bottoms show a date range; "fitted envelope, not a forecast" wording is nearby.
7. **Controls:**
   - change each of the 6 parameters and the anchor, and check that lines, colours, breach markers and projections redraw;
   - copy the URL into a new tab and check the same view appears;
   - Reset returns to the latest fit;
   - set the top gap coefficient negative (or the exponent so the band crosses fair): a visible invariant warning must appear, and the value must not be clamped.
8. The uncertainty toggle is off by default. When on, the bands appear along with the share of invalid draws.
9. Dark mode (OS setting) is readable, including the tooltip. On mobile (375 px) there is no horizontal scroll and a tap shows the tooltip.
10. **Footer** on every page: the not-financial-advice line and the Coin Metrics CC BY-NC 4.0 credit. Page source has `noindex`, and `/robots.txt` disallows everything.
11. The staleness notice appears only when the data is more than 3 days old (test with a mocked date or the Playwright test).

## F. Automation and hosting

1. In GitHub Actions, the `data-update` workflow has a schedule; recent runs either commit and call the deploy hook, or exit with no commit when nothing changed.
2. Trigger the workflow manually twice in a row. The second run must make no commit.
3. The Vercel dashboard (or the deployment list) shows a production deploy that matches the last data commit.
4. Confirm the repo is private. Note whether the production URL is publicly reachable (expected: yes, unlisted).
5. Failure path: the workflow fails visibly when both sources fail (the `force_fail` dispatch input, `coinmetrics,bitstamp`), with no partial commit: test, build, commit and deploy are skipped.
6. Push race: read the commit step of `data-update.yml`. There is no rebase; a rejected `git push` fails the step under `bash -e` before `changed=true`, so the deploy is skipped and the next run starts from a fresh checkout.
7. Staleness notice: `tests/e2e/staleness.spec.ts` (hidden on day 3, shown on day 4, on every page) and the stale-clock axe cases in `tests/e2e/a11y.spec.ts` pass.

## G. Module contract

*(Owner change, 2026-12-07: the percentile module was retired and its readout moved onto /power-law/; see [standing/QA.md](standing/QA.md). Check these against the git history up to the commit before that change, and check now that removing it needed only its manifest line in `registry.ts`: the nav lists Power-law bands alone with no layout edits.)*

1. `percentile` appears in the nav only because of its manifest in `registry.ts`; no layout edits were needed. Check the git history of `Base.astro`.
2. It reads power-law values only through `power-law/public.ts`.
3. Its `build` hook (if any) writes only under `data/modules/percentile/`.

## Results

| ID | Check | Result (pass / fail / not run) | Notes / evidence |
|---|---|---|---|
| A1 | Build and tool suite | | |
| A2 | lib → module import blocked | | |
| A3 | Cross-module import rule | | |
| B1 | validate:data | | |
| B2 | Price file shape | | |
| B3 | Idempotent update | | |
| B4 | Contract failures | | |
| B5 | Fallback | | |
| B6 | Cross-check | | |
| B7 | Halvings | | |
| B8 | No restricted data | | |
| C1 | Golden fixture | | |
| C2 | Parameter tolerances | | |
| C3 | Reference values | | |
| C4 | Spreadsheet oracle | | |
| C5 | Property tests | | |
| D1 | Validation report | | |
| D2 | Determinism | | |
| D3 | No look-ahead | | |
| D4 | Provisional low | | |
| D5 | Vintages | | |
| E1 | Default fit and preset | | |
| E2 | Tooltip rule | | |
| E3 | Year ticks | | |
| E4 | No shaded boxes | | |
| E5 | Colours and markers | | |
| E6 | Projections | | |
| E7 | Controls, URL, warnings | | |
| E8 | Uncertainty toggle | | |
| E9 | Dark mode and mobile | | |
| E10 | Footer, credit, noindex | | |
| E11 | Staleness notice | | |
| F1–F5 | Automation and hosting | | |
| G1–G3 | Module contract | | |
