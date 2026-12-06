# Plan: design pass (refine the current look)

## Context

DESIGN.md (2026-12-05) chose "prototype look now, design pass after module 1". Modules 1 and 2 are now live. Today:

- **Crowded labels.** The power-law chart's marker labels have no collision handling. "2029/2033/2037 top", "2030/2034 bottom" and the 2021–2025 markers bunch together, and on phones it gets worse.
- **No shared styles.** Every page carries its own copies of h1, h2, table, `.lede` and `.note` rules, and they have drifted apart. Sizes are ad hoc pixels (8 font sizes, 10 spacings). Two accent colours are hard-coded.
- **Percentile is tables only.**
- **The home page is an unstyled list.**

**Your answers (2026-12-06):**

| Question | Answer |
|---|---|
| Depth | **Refine** the current quiet, chart-first identity. Not a new look. |
| Audience | **You now, portfolio later.** Must hold up when made public without another redesign. |
| Scope | Power-law page, percentile page, home page, validation page and shared layout |

**Mode:** Operate/Read, a research tool. Precision and restraint over expression. Built code-first, with no image comps.

**What stays:**
- All content, numbers, data and the model.
- The chart rules: tooltip by date, ticks on 1 January, no shading, price colour zones.
- Light and dark from the system setting.
- Every Playwright contract listed under "Pinned" below.

## Approach

### D0 Product and design records (no code)
- **`PRODUCT.md`:** write it from PROMPT/DESIGN and your answers (impeccable init). Covers users, purpose, constraints, evidence, the not-a-forecast stance, and the CC BY-NC credit.
- **Plan files:** save this plan as `docs/plan/design-pass/DESIGN.md`, plus `CHECKLIST.md` and `QA.md` beside it, per the global flow.
- **`DESIGN.md` at the repo root** (the visual system) is written at the **end**, from the built result, with `impeccable document`. It is not written up front.

### D1 One style system (shared layout)
- **New `src/styles/site.css`, imported once in `src/layouts/Base.astro`.** It holds:
  - The existing colour variables, plus `--warn`, `--danger`, `--focus` and `--select`. (Changed while building: the series colours stay only in `COLORS` in `src/lib/chart/theme.ts`, which the canvas and the tests read.)
  - A small type scale: 12 / 13 / 14 / 16 / 20–22. (Changed while building: 12 / 13 / 14 / 16 / 18 / 22; section headings at 18px keep a clear step below the 22px page title.)
  - A 4px spacing scale.
  - Shared `h1`/`h2`/`h3`, `.lede`, `.note`, `.facts`.
  - One table component: `.table-wrap`, `th`/`td`, `.num`, and a single total-row style used by both `tfoot td` and `tr.total`.
- **Remove the duplicates** from `power-law/Page.astro`, `ValidationPage.astro` and `percentile/Page.astro`. Each page keeps only the rules that belong to it alone.
- **Header, nav, footer, stale notice:** tighten them on the scale. The nav shows the current page clearly; the stale notice gets the warning token.
- **Chart theme (`src/lib/chart/theme.ts` `readTheme`):** re-read the theme on a `prefers-color-scheme` change and redraw, so a scheme switch no longer needs a reload.

### D2 Power-law page
- **Label placement.** New pure helper `src/lib/chart/labels.ts`:
  - It takes candidate labels, each with an anchor point, preferred sides (above or below, left or right) and a text width from `measureText`.
  - It places them greedily in priority order: confirmed extremes, then the provisional label, then projections. (Changed while building: the plan put the provisional label last, but it marks the current state of the cycle, so it claims space before projections.)
  - It avoids every placed label's box and every marker, and clips to the chart area.
  - A label that cannot be placed is dropped. Its marker stays, and so does the tooltip.
  - It is unit-tested on fixed boxes.
- **Wire it in** at `src/modules/power-law/ui/PowerLawChart.ts:201-211`, replacing the fixed ±9px offsets and the `label.includes('top')` rule.
- **Narrow widths:** shorter projection labels ("’29 top"). Marker radius and label font scale a step down below the 960px tier, using the same breakpoints as `yearTicks.ts`. (Changed while building: the marker radius steps down and projection labels shorten; the label font stays 11px at every width, already the smallest that reads well.)
- **Legend and controls (`Page.astro` legend/`.chip`, `.controls`):**
  - (Changed while building: the key moved below the chart, so on a phone the chart is in the first screen.)
  - A tighter legend that wraps cleanly at 375px.
  - Controls grouped as preset/anchor/uncertainty, then a params grid with consistent label alignment.
  - Warnings use the `--danger` token.
- **Notes under the chart:** one readable block (fit info, provisional low, validation link) with a clear hierarchy.

### D3 Percentile page: add a chart

(Changed while building: the charts are HTML and CSS, with marks placed by percentage on a shared log track, not SVG. A scaled SVG shrinks its text to about 6 px on a phone. The latest value is one value for every row, so it is drawn as one vertical line across the chart, not a marker per row. Tick labels alternate on narrow screens so they never touch.)

- **A static SVG built at build time** inside `percentile/Page.astro`, with no client JS. One row per era plus "All days". Each row shows:
  - a p5–p95 rule and a p25–p75 bar
  - a median tick
  - a marker for the latest value, on a log price axis
- **A second identical chart** shows close ÷ fair, with a 1× reference line.
- **Accessibility:** each SVG gets a `<title>`/`<desc>`, and the tables stay as the accessible data. The headline sentences stay as they are.
- **Code:** the layout maths goes in a small pure function, `src/modules/percentile/ui/rangeChart.ts`, with unit tests (value to x on a log axis, row geometry).

### D4 Home page
- **`src/pages/index.astro`:** a short intro plus one block per live module. Each block shows the title, the summary, and one live figure computed at build time from committed data, labelled with its date:
  - Power-law: the latest close and its ratio to fair.
  - Percentile: the share of days below the latest close.
- **No new claims.**

### D5 Validation page
- Adopt the shared tables and headings.
- Clearer section intros. Numbers stay tabular and right-aligned.

### D6 Finish
- **Look at the result:** every page at 1280 and 375px, in light and dark.
- **Run `impeccable critique`/`polish`** on the result and fix what it finds.
- **Write the root `DESIGN.md`** with `impeccable document`.
- **Add a "Design" section to `.claude/skills/verify/features/`.**
- **Run the `qa-reviewer`** against `docs/plan/design-pass/QA.md`.

## Pinned (must keep passing; don't change these)
- **Dark background:** exactly `#1a1a19` (`layout.spec.ts:38`).
- **No shading on the power-law chart:** no `fill`, and the 4 probe pixels stay empty (`chart-rules.spec.ts:194`). New labels must not land on those pixels; they sit far from the markers.
- **Year ticks:** the counts 16, 7 and 5 at the tested widths, and at least 3px of gap between labels. Keep the tick font size and the `.wrap` and body padding behaviour.
- **Chart details:**
  - Dash patterns `[6,4]` and `[2,3]`.
  - `SNAP_PX` 8. If marker radius changes at narrow widths, keep the snap distance at 8 or more and update the test's 8.5 together with it.
  - Dataset labels, tooltip text format, form labels, headings, and the body strings listed in the inventory.
- **Page structure:**
  - Every `id`, `data-*`, `role` and `aria-label` hook used by the tests.
  - The table column order: percentile median is index 8, plus the validation indices.
- **Accessibility:** axe passes (WCAG 2.1 AA) in light, dark and the stale state; no overflow at 375px outside `.table-wrap`.

## Tests to add
- **`src/lib/chart/labels.test.ts`:** no two placed boxes overlap, all boxes are inside the area, priority order holds, and a label that doesn't fit is dropped.
- **Chart label check (e2e):** at 1280, 375 and 320px, read the placed label boxes from `window.__powerLaw` (expose them on the hook). Assert no box overlaps another or leaves the chart area, and that every confirmed extreme keeps its label at 1280px.
- **`rangeChart.test.ts`:**
  - the log-scale mapping
  - every era gets exactly one row
  - the latest-value marker lands at the right x
- **Percentile e2e:** the SVG rows match the era table rows, and the latest-value marker is present.
- **Home e2e:** each live module's block links to its route and shows its figure, labelled with the data date.
- **Theme e2e:** after an `emulateMedia` scheme switch, the chart's tick colour follows without a reload.

## Order and checks
D0 → D1 → D2 → D3 → D4 → D5 → D6. Each phase ends with these all green:
- `npx tsc --noEmit -p .`
- `npm run lint`
- `npm run depcruise`
- `npm test`
- `npm run check`
- `npm run build`
- `npx playwright test` (builds and serves its own preview on 4322)

Each phase is then committed and pushed. This work runs alongside the open 5.1 and H.1 items, which wait on the scheduled data runs and touch no files this pass changes.

## Verification (end to end)
1. The full gate above is green.
2. **The verify skill** (`node .claude/skills/verify/scripts/verify.mjs launch`, then the chart and percentile recipes):
   - Screenshots of `/`, `/power-law/`, `/power-law/validation/` and `/percentile/` at 1280 and 375px, in light and dark.
   - On those screenshots: no overlapping chart labels, the percentile range charts are readable, and nothing overflows.
3. **Checks against the inventory:**
   - `grep` finds no hard-coded hex colours in the page `<style>` blocks.
   - The h1, h2 and table rules exist once, in `site.css`.
4. **Independent QA:** `Run QA: follow docs/plan/design-pass/QA.md against docs/plan/design-pass/DESIGN.md and report every gap.`
