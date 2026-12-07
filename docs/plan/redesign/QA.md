# Redesign QA guide

A fresh reviewer can follow this without the build conversation. Read [DESIGN.md](DESIGN.md) and the direction contract in `.impeccable/surfaces/src-modules-power-law-page-astro.md` first.

**Setup:**
1. `git switch redesign/ephemeris`.
2. `npm ci`.
3. `node .claude/skills/verify/scripts/verify.mjs launch`; it prints `READY http://localhost:4329`.
4. Stop the preview with `verify.mjs stop` before running `npm run gate`.
5. Never touch port 4321.

| # | Requirement | How to check |
|---|---|---|
| Q1 | Site renamed; no "Bitcoin research" left | `npm run build`, then `grep -ri "bitcoin research" dist` returns nothing; the home h1 and titles read as in DESIGN D1 |
| Q2 | Dark in both system settings, tokens as designed | Emulate light and dark; the body background is rgb(15, 18, 22) in both; `npx playwright test layout` |
| Q3 | WCAG AA and no overflow at 375 px | `npx playwright test a11y layout`; manually at 375 px on /, /power-law/, /power-law/validation/ and /about/, document.scrollWidth ≤ 375 |
| Q4 | Power-law order: chart + readout, then settings, notes beside eras, cycles, validation | At 1440×900 the chart and headline are both visible without scrolling; the order of `section[id]` in the DOM matches D2 |
| Q5 | Section index links and live figures | Click each index link and the target panel scrolls into view; change nFair until today flips above fair, and the §2 index figure reads "better than" and equals the headline |
| Q6 | Settings compartments | Fair holds nFair and AFair; Top line holds topP, topC and topS; Bottom line holds botP, botC and botS; the preset row holds Preset, Bottom anchor, uncertainty, candles, candle size and Reset; controls.spec passes |
| Q7 | Controls behave as before | controls.spec, candles.spec, zoom.spec, live.spec; by hand, presets, Reset, URL round-trip, and candles on with size Weekly |
| Q8 | Chart rules intact | chart-rules.spec, chart-drawing.spec, chart-labels.spec; no fill inside the plot area (`__powerLaw.chart` datasets have no fill) |
| Q9 | Axis tags | Hover nothing; the tags on the right axis read top, fair and bottom at the latest day (compute with `bands(params)` from `#pl-data`) and today's price in amber; they never overlap |
| Q10 | Crosshair axis labels | Hover a day; the x-axis label equals the tooltip title date, and the y-axis label equals the price at the cursor |
| Q11 | Amber only for today | Inspect computed colours: amber appears only on the top-bar price, today's tag and guide, the headline share, the gauge tick and the active index entry |
| Q12 | Readout gauge | The tick's position equals today's band place (clamped 0–100%); its label matches the detail line |
| Q13 | Home live summary | The share equals the power-law headline at the last close (home.spec); the small chart has no fill and links to /power-law/ |
| Q14 | Validation page | validation.spec passes; the tables are unchanged in content |
| Q15 | About page | /about/ is 200, linked in the nav, links to https://mahabdulkhaliq.github.io/, has the footer disclaimer, and axe is clean |
| Q16 | Kept wording | "Based on this fit", "not a forecast", "Not financial advice", and the footer credits are on every page; noindex is on every page |
| Q17 | Whole gate | `npm run gate` is green on the branch |
| Q18 | Nothing pushed | `git status -sb` shows the branch with no upstream; `git log origin/main..` lists the local commits only |

**Edge cases to try:**
- Live price unavailable (offline): the top bar shows the last close and the tag still draws.
- Stale data: the stale notice still shows (staleness.spec).
- Traditional preset: the warnings stay hidden, and the tags follow the sloped lines.
- An extreme setting: nFair = 3 produces warnings, and the ranking may vanish ("No ranking" text); the index then shows "no ranking".
- Zoomed in: the tags show the latest-day values, or hide when the latest day is out of view.

## Results

| # | Result | Evidence |
|---|---|---|
| Q1 | | |
| Q2 | | |
| Q3 | | |
| Q4 | | |
| Q5 | | |
| Q6 | | |
| Q7 | | |
| Q8 | | |
| Q9 | | |
| Q10 | | |
| Q11 | | |
| Q12 | | |
| Q13 | | |
| Q14 | | |
| Q15 | | |
| Q16 | | |
| Q17 | | |
| Q18 | | |
