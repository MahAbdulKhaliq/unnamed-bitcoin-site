# Design pass checklist

Plan: [DESIGN.md](DESIGN.md). QA guide: [QA.md](QA.md). Each phase ends with the full gate green, then a commit and push:
`npx tsc --noEmit -p .`, `npm run lint`, `npm run depcruise`, `npm test`, `npm run check`, `npm run build`, `npx playwright test`.

## D0 Records

- [x] **D0.1 `PRODUCT.md`** at the repo root from PROMPT/DESIGN and the owner's answers.
  Done when: the file exists with the product-schema comment and no visual decisions in it.
- [x] **D0.2 Plan files** `docs/plan/design-pass/{DESIGN,CHECKLIST,QA}.md`.
  Done when: all three exist and are committed.

## D1 One style system

- [x] **D1.1 `src/styles/site.css`** imported once in `Base.astro`: colour variables (existing plus `--warn`, `--danger`; series colours stay in `COLORS`, see DESIGN.md), type scale, spacing scale, shared headings, `.lede`, `.note`, `.facts`, one table component.
  Done when: `grep -n "h1 {\|table {\|.table-wrap" src/modules -r` finds nothing; pages look the same or better at 1280/375 light/dark; full gate green.
  *Verified 2026-12-06: src/styles/site.css (tokens, shell, text, tables) imported once in Base.astro; the h1/h2/h3/.lede/.note/table rules left all three pages (only the page-specific .legend h2 remains). Deviation: series colours stay only in COLORS in src/lib/chart/theme.ts, which the canvas and the tests read; a CSS copy would drift. Full gate green (vitest 223, playwright 88).*
- [x] **D1.2 Header, nav, footer, stale notice** on the scale; no hard-coded hex in any page or layout `<style>`.
  Done when: `grep -nE "#[0-9a-fA-F]{3,6}" src/**/*.astro` finds only the variable definitions in `site.css` (none in .astro); axe green.
  *Verified 2026-12-06: a grep for hex colours in src/**/*.astro finds nothing; the stale notice uses --warn, warnings use --danger; the nav underlines the current section; focus ring, selection, link underline offset and scrollbar are themed. axe green in light, dark and stale.*
- [x] **D1.3 Chart theme follows a scheme switch** without reload.
  Done when: a new e2e test switches `emulateMedia({ colorScheme })` and the chart's tick colour changes.
  *Verified 2026-12-06: chart-drawing.spec 'a light/dark switch recolours the axes without a reload' passes; with the matchMedia listener disabled it fails.*

## D2 Power-law page

- [x] **D2.1 `src/lib/chart/labels.ts`**: greedy, priority-ordered label placement that avoids placed labels and markers, stays inside the chart area, and drops what doesn't fit.
  Done when: `labels.test.ts` passes (no overlaps, inside area, priority order, drop).
  *Verified 2026-12-06: src/lib/chart/labels.ts placeLabels + labels.test.ts, 7 tests (centred on the preferred side, no overlaps among 30 crowded labels, all inside the area, priority keeps the first spot, obstacles avoided, no room means dropped, edge labels slide inward, preferred alignment first).*
- [x] **D2.2 Wire labels into `PowerLawChart.ts`**; expose placed boxes on `window.__powerLaw`; short projection labels and smaller markers/labels below 960 px.
  Done when: e2e at 1280, 375 and 320 px finds no overlapping or out-of-area label boxes, and every confirmed extreme is labelled at 1280; all existing chart tests pass.
  *Verified 2026-12-06: PowerLawChart.ts places labels with every marker and projection whisker as an obstacle; priority confirmed > provisional > projected (changed from the plan, see DESIGN.md); short projection tags (’29 top, ’30 low) and 4 px markers below 960 px; labels() on window.__powerLaw. tests/e2e/chart-labels.spec.ts: 1280, 375, 320 px and the prototype projections with uncertainty: no overlaps, all inside chartArea; all 8 confirmed extremes labelled at 1280. Mutation: removing the collision check fails 3 of the width tests. Seen: 15 labels at 1280, 11 at 375. Chart rules and drawing specs unchanged and green.*
- [x] **D2.3 Legend, controls, notes** restyled: legend wraps at 375 px; controls grouped; warnings use `--danger`; notes one block.
  Done when: screenshots at 1280/375 light/dark show it; controls.spec, a11y green.
  *Verified 2026-12-06: the key moved under the chart as a compact flowing list (sentence-case group names instead of uppercase tracked labels); at 375 px the chart now starts in the first screen instead of at 511 px. Notes in one .chart-notes block; settings under a visible 'Model settings' heading, 28 px controls with hover states, params separated by a rule; warnings use --danger. Full gate: vitest 230, playwright 93.*

## D3 Percentile charts

- [x] **D3.1 `src/modules/percentile/ui/rangeChart.ts`**: pure layout for a log-axis range chart (rows, p5–p95 rule, p25–p75 bar, median, latest marker, reference line).
  Done when: `rangeChart.test.ts` passes.
  *Verified 2026-12-06: src/modules/percentile/ui/rangeChart.ts (rangeChart, logTicks) with tests/rangeChart.test.ts, 5 tests: log mapping to percent, one row per input with every band placed, latest and reference x, domain widened and padded, 1-2-5 ticks or powers of ten.*
- [x] **D3.2 Two static range charts** on `/percentile/` (close, close ÷ fair with a 1× line), drawn in HTML/CSS with a text caption; the tables stay as the data.
  Done when: percentile e2e checks chart rows = table rows, the latest line and the 1× line sit at the computed x, and axis labels never touch at 1280/375/320; axe green; no overflow at 375 px.
  *Verified 2026-12-06: two range charts on /percentile/ (HTML/CSS, see the DESIGN.md change note), caption names the latest value; percentile.spec: rows = table rows in order, latest line and 1x line at the computed x, caption shows the latest value, axis labels never touch at 1280/375/320 (alternate ticks hide under 600 px; without that rule two labels touched at 375). a11y green including 375 px overflow. Full gate: vitest 235, playwright 97.*

## D4 Home page

- [x] **D4.1 Module blocks** with title, summary and one dated live figure each.
  Done when: home e2e checks each live module's link and figure; the figures match the module pages.
  *Verified 2026-12-06: src/pages/index.astro: intro lede, then one block per live module (title link, summary, one dated figure computed at build time through power-law/public.ts and the new percentile/public.ts). home.spec: each block links to its route with its summary; the power-law figure equals the close, ratio and fair on /percentile/, and the percentile figure carries the same date and share. Rows separated by hairlines, not cards. Full gate: vitest 235, playwright 98.*

## D5 Validation page

- [x] **D5.1 Shared tables and headings**, clearer section intros.
  Done when: validation.spec green; screenshots at 1280/375.
  *Verified 2026-12-06: ValidationPage.astro has no style block of its own since D1; headings, lede, notes and the tables (tfoot total row) come from site.css. validation.spec green; checked at 1280 px in dark.*

## D6 Finish

- [x] **D6.1 Look and polish**: every page at 1280 and 375, light and dark; `impeccable critique` findings fixed.
  Done when: screenshots saved under `.claude/verify-evidence/design-pass/`; critique findings addressed or noted.
  *Verified 2026-12-06: 16 screenshots (4 pages x 1280/375 x light/dark) under .claude/verify-evidence/design-pass/ via .claude/skills/verify/scripts/shots.mjs. Critique by inspection: labels clear at all widths, key and settings tidy, range charts readable in both themes, validation tables scroll inside .table-wrap at 375. Fixed: footer hairline now spans the shell like the header (text keeps 100ch); percentile tables capped at the chart width (880px). No other findings.*
- [x] **D6.2 Root `DESIGN.md`** via `impeccable document`, and a verify feature file for the design system.
  Done when: both exist.
  *Verified 2026-12-06: root DESIGN.md (impeccable document, scan mode) with frontmatter tokens matching src/styles/site.css and COLORS, and the eight canonical sections; North Star 'The Lab Notebook' chosen from PRODUCT.md and the operator's refine-the-look answer, open to revision. Component claims checked against code; controls moved to the shared --radius token so DESIGN.md is true. Sidecar .impeccable/design.json skipped (only feeds impeccable's live panel). Verify feature file .claude/skills/verify/features/design-system.md plus README index line (local, .claude/ is not committed).*
- [x] **D6.3 Independent QA**: `qa-reviewer` against [QA.md](QA.md); findings fixed and re-checked.
  *Verified 2026-12-06: qa-reviewer verdict PASS WITH ISSUES; gate green. Fixed: /percentile/ overflowed 4-6 px at 375/320 (edge axis label); edge ticks now anchor inside the track and drop under 600 px; a11y.spec overflow check now compares against the configured width (isMobile had widened innerWidth and hidden it), failed before the fix and passes after. Docs corrected: root DESIGN.md sizes, CHECKLIST token name and confirmed count (8), QA.md S1 allows scoped overrides; deviations recorded in DESIGN.md (18 px heading step, 11 px label font at all widths). Tooltip on --radius/--fs-xs tokens; home double hairline removed. Accepted, not fixed: labels may cross band lines; percentile.spec does not assert the band marks (QA recomputed them by hand, within display rounding). Re-check: a11y + percentile 32 passed; full gate vitest 235, playwright 98.*
