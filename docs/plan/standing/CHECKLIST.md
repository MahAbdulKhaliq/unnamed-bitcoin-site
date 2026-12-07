# "Where Bitcoin stands" checklist

Design: [DESIGN.md](DESIGN.md). QA: [QA.md](QA.md). Tick an item only once its "Done when" is verified, with a dated note.

## S1 Model

- [x] **S1.1 Band position and standing** (`src/modules/power-law/model/standing.ts`, `src/modules/power-law/tests/standing.test.ts`): `bandPosition`, `standing()` with `now`, `eras` and `extremes` (`toNow`, `toThen`); the era split and position counting move here from the percentile module.
  Done when: standing.test passes, covering position 0/0.5/1 at bottom, log midpoint and top; the share direction flips at fair; ties count as neither; the ranked day is left out of its own set; `toThen` ignores later days; eras split on halving days; a real-data pin for the 2022 bottom computed independently in the test.
  *Verified 2026-12-07: standing.test 6 passed (positions 0/0.5/1/1.5 on exact flat lines; share flips at fair; ties neither; the ranked close left out; toThen ignores later days; eras split on halving days; latest close and 2022 bottom pinned against the line formulas written out in the test).*

## S2 The readout

- [x] **S2.1 Section and renderer** (`src/modules/power-law/ui/standing.ts`, `Page.astro`): "Where Bitcoin stands" under the chart notes with headline, detail line, era table, cycle-extremes table and note.
  Done when: standing.spec checks the default view's headline, detail and both tables against `standing()` computed in the test from the committed data.
  *Verified 2026-12-07: standing.spec 'the default view ranks the last close…' checks headline, detail, era rows and cycle-bottom rows against standing() computed from the committed data; screenshots at 1280 and 375, light and dark, show the section with no page overflow.*
- [x] **S2.2 Follows settings and the live price** (`Page.astro` wiring): recomputed on every settings change and every live check; a live rate newer than the last close is "now".
  Done when: standing.spec shows a typed param changing the figures, a routed live rate named "live price" in the detail, and an above-fair view saying "better than" with cycle tops listed.
  *Verified 2026-12-07: standing.spec shows nFair 4.3 turning the headline to 'better than' with cycle tops listed and Reset restoring the figures, and a routed live rate ranked with 'live price at' in the detail; by hand on the preview the real Coin Metrics rate ($47,773) was ranked.*

## S3 Retire the Percentile page

- [x] **S3.1 Remove the page and module, redirect old links** (`src/modules/percentile/`, `src/pages/percentile/`, `registry.ts`, `astro.config.mjs`, e2e page lists): `/percentile/` redirects to `/power-law/#standing`.
  Done when: the nav lists only Power-law bands, `/percentile/` lands on `/power-law/#standing` in standing.spec, and layout, a11y and staleness specs pass over the remaining pages.
  *Verified 2026-12-07: src/modules/percentile, src/pages/percentile and percentile.spec removed; registry lists power-law only; astro redirect '/percentile/' to '/power-law/#standing' checked in standing.spec; layout, a11y and staleness specs pass over the three remaining pages (gate: playwright 106 passed).*
- [x] **S3.2 Home figure** (`src/pages/index.astro`, `home.spec`): the power-law entry adds the headline sentence for the last close on the latest fit.
  Done when: home.spec checks the sentence against `standing()` computed in the test.
  *Verified 2026-12-07: the home power-law figure adds 'worse/better than X% of days' from standing() at build; home.spec matches it against the power-law page's headline share and date.*

## S4 Finish

- [x] **S4.1 Docs and verify map** (`docs/plan/DESIGN.md`, `docs/plan/ARCHITECTURE.md`, root `DESIGN.md`, `.claude/skills/verify/features/`): the percentile module is recorded as retired and the readout is described.
  Done when: `grep -rn "/percentile/" src docs DESIGN.md .claude/skills/verify` shows only the redirect and history notes.
  *Verified 2026-12-07: grep for /percentile/ in src, docs and the verify skill shows only the redirect, retirement notes and history (main CHECKLIST 6.1, chart-live and standing plans); root DESIGN.md, docs/plan/DESIGN.md and QA.md, and the verify feature map updated.*
- [x] **S4.2 Evidence** (`.claude/skills/verify/scripts/standing-shots.mjs`): screenshots at 1280 and 375 px, light and dark, default view, an above-fair view, and with a live price.
  Done when: the screenshots show the section readable with no page overflow, and `npm run gate` passes.
  *Verified 2026-12-07: standing-shots.mjs on the final build captured default and above-fair views at 1280 and 375 px, light and dark, ranking the real live price ($47,680, 20:05 UTC); overflow=false in all eight; npm run gate passed (playwright 106).*
- [x] **S4.3 Independent QA**: the qa-reviewer runs against [QA.md](QA.md); its findings are fixed and re-checked.
  Done when: the re-check reports no open findings.
  *Verified 2026-12-07: the qa-reviewer (PASS WITH ISSUES) recomputed every figure independently and matched the page; it found the redirect dropping #standing, NaN/Infinity on settings with no band, the whole section re-announced each minute, and a missing ARCHITECTURE note. Fixed in 3a06aff (gate: playwright 108). A narrow sonnet re-check passed all four: both links end at /power-law/#standing with the heading at the viewport top; four no-band settings show the 'No ranking' message with no NaN or Infinity; only #standing-headline is live and a MutationObserver saw 0 mutations over 70 s; ARCHITECTURE.md:173 has the note. Not fixed by choice: the section is empty without JavaScript (not required).*

## S5 Since line

- [x] **S5.1 "Since" line** (`model/standing.ts` `record`, `ui/standing.ts`, `standing.test`, `standing.spec`): owner request 2026-12-07; see DESIGN S2 and QA R7a.
  Done when: unit tests cover the no-record, stretch-to-now, days-apart, too-short, too-broken and above-fair cases; standing.spec checks the line in every view and recomputes the stretch independently; `npm run gate` passes.
  *Verified 2026-12-07: standing.test has 4 new cases (no record, stretch to now and days apart, too short and too broken, above fair), 11 passed; standing.spec checks the line in every view and recomputes the stretch from the line formulas; npm run gate passed (playwright 109). On the preview with the live price ($47,639) the page reads 'Apart from Dec 4, Dec 5 and Dec 6, 2026, the lowest place in the band since Mar 26, 2017.'*
- [x] **S5.2 Name the spell's deepest day** (`model/standing.ts` `findRecord`, `ui/standing.ts`, `standing.test`, `standing.spec`): owner request 2026-12-07; the since date alone pointed at a shallow Mar 2017 dip while the 2015-16 spell went far lower. See DESIGN S2 and QA R7a.
  Done when: unit tests cover the spell's deepest day, the year-gap boundary of the spell, no deepest day when the since day is it, and above fair; standing.spec recomputes the spell from the line formulas; `npm run gate` passes; the page reads the new sentence with today's place, the since day's place and the deepest day.
  *Verified 2026-12-07: standing.test 12 passed (spell deepest day, year-gap boundary, no deepest when it is the since day, above fair); standing.spec recomputes the stretch and spell from the line formulas; npm run gate passed (playwright 109). On the preview with the live price the page reads 'Apart from Dec 4, Dec 5 and Dec 6, 2026, today's 7.9% is the lowest place in the band since Mar 26, 2017, when it sat at 7.7%. That earlier low spell went down to -9.8%, on Aug 24, 2015.'; with nFair lowered by 0.05 it moves to Mar 16, 2020 and the Mar 12, 2020 low. Same commit, owner wording: the headline now opens 'Based on this fit,' (DESIGN S2, QA R2, root DESIGN.md, verify map).*
- [x] **S5.3 Traditional preset, and the since line from the start of the data** (`config/traditional.json`, `ui/Controls.ts` `PRESETS`, `Page.astro`, `model/standing.ts`, `controls.spec`, `standing.spec`, `standing.test`): owner request 2026-12-07. Selecting Traditional showed no since line because the stretch from the start of the data to the first lower day was not counted.
  Done when: controls.spec checks Traditional's fair, top and bottom against the published formula; standing.spec checks the readout on Traditional's lines; standing.test covers "only a few recent days further out"; `npm run gate` passes.
  *Verified 2026-12-07: controls.spec checks Traditional's fair, top and bottom on 2026-12-05 against 10^-17.016 x t^5.845, x3.5 and x0.35; standing.spec ranks on Traditional's lines; standing.test 13 passed (a few recent days further out); npm run gate passed (playwright 111; an earlier run had one live.spec timing flake, which passed 3 of 3 alone). On the preview Traditional reads 'Based on this fit, Bitcoin is currently worse than 99.9% of days. Apart from Dec 4, Dec 5 and Dec 6, 2026, no day since Jul 18, 2010 sat lower in the band.' with today below the 0.35x line (-15% of the band); screenshot .claude/verify-evidence/traditional-chart.png. It shows five true warnings (gap exponents 0, and the 2021 and 2025 tops under the 3.5x line).*
- [x] **S5.4 No warnings on Traditional** (`ui/Controls.ts`, `controls.spec`): owner request 2026-12-07.
  Done when: controls.spec shows #warnings hidden on Traditional, visible after an edit makes the view Custom, and hidden again on reselecting it; `npm run gate` passes.
  *Verified 2026-12-07: controls.spec shows #warnings hidden on Traditional, visible after typing topC 1.3 (Custom), hidden again on reselecting Traditional; npm run gate passed (playwright 111).*

## S6 Exact power-law lines

- [x] **S6.1 Slope terms in the model** (`model/types.ts`, `model/bands.ts`, `model/invariants.ts`, `model/standing.ts`, unit tests): `topS`/`botS` optional, read as 0; invariants sample the crossing when a slope is set; `bandPosition` is NaN where top <= bottom.
  Done when: unit tests show topP 0 with topS gives exactly 10^a x t^n, absent slopes change nothing (golden master and existing tests pass), a slope that meets fair before 2100 warns with the year, and crossed lines give no ranking.
  *Verified 2026-12-07: slopes.test (7 tests) shows topP 0 with topS gives 10^a x t^n to 1e-12, absent slopes leave fitted lines bit-identical, Traditional equals Bitbo's three lines, a slope meeting fair before 2100 warns with the year (2089 for Traditional's top, 2017 for a test bottom) and drops the convergence warning, and crossed lines give no ranking; FitParams keeps the fit and bootstrap at six numbers; all 288 unit tests pass, golden master included.*
- [x] **S6.2 Form, URL and presets** (`ui/urlState.ts`, `ui/Controls.ts`, `Page.astro`, `config/traditional.json`, `urlState.test`, `controls.spec`): two inputs, `topS`/`botS` in the URL, Traditional's resistance from S6.
  Done when: a link without `topS`/`botS` restores its old view; controls.spec checks Traditional's fair, resistance and support on a hovered day against 10^-17.016 t^5.845, 10^(log10 fair-A + 3.647) t^(5.845 - 0.816) and 0.35x fair; `npm run gate` passes; the chart matches the owner's screenshot (the resistance line meets the 2011, 2013 and 2017 tops and runs well above the 2021 and 2025 tops, as on Bitbo's chart).
  *Verified 2026-12-07: urlState.test reads a six-param link with slopes 0 and round-trips topS=-0.816; controls.spec checks Traditional's eight inputs and its fair, resistance (10^-13.369 t^5.029) and support (0.35x) on 2026-12-05 from the published and measured formulas, and slopes nudging 0 to 0.01; npm run gate passed (playwright 111). On the preview the chart matches the owner's Bitbo screenshot (resistance meets the 2011, 2013 and 2017 tops and runs well above the 2021 tops and the 2025 top, which sits near fair; support parallel under fair. Corrected after QA: the first note said it touched the 2025 top, which it does not, here or on Bitbo's chart), warnings hidden, no overflow at 375 px; .claude/verify-evidence/traditional-exact.png.*
- [x] **S6.3 Docs and independent QA**: DESIGN and ARCHITECTURE model formula, QA rows, verify map; a qa-reviewer pass on S6.
  Done when: the reviewer's findings are fixed and re-checked.
  *Verified 2026-12-07: DESIGN/ARCHITECTURE carry the slope formula and the sampled-crossing deviation, QA R12-R15, verify map updated. qa-reviewer (PASS WITH ISSUES) recomputed every figure independently; it found the S6.2 chart claim wrong (the 2025 top sits near fair, 0.26x the resistance, as on Bitbo's chart), the since line hidden when the longest stretch was too broken, equal-looking places (7.7% vs 7.7%), '100.0%' for 5,983 of 5,985, and ranking on a sloped top line under fair. Fixed in 5fd1144 (gate: playwright 111, 293 unit tests). A narrow sonnet re-check passed all five (a $150k live price now gives 'since Oct 27, 2025'; '7.750% ... 7.747%'; Traditional reads 99.9%; topS -0.1 gives No ranking with no NaN; R13 ratios recomputed 1.021, 1.143, 0.973, 0.642, 0.544, 0.264); its one leftover, QA R7a's 'longest' wording, is fixed.*
