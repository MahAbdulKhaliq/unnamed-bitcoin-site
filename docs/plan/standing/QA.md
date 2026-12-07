# "Where Bitcoin stands" QA guide

For a reviewer with no memory of the build. Read [DESIGN.md](DESIGN.md) first. Repo: G:\Work\bitcoin-site. Windows, Node only (`node -e` for scripting). Never touch port 4321 (the owner's dev server) and never print `.env*`.

## Setup

1. `npm ci` if `node_modules` is missing.
2. `npm run gate` runs tsc, lint, depcruise, vitest and astro check in parallel, then the whole Playwright suite. It must pass. Stop the verify preview first (`node .claude/skills/verify/scripts/verify.mjs stop`).
3. For looking: `npm run build`, then `node .claude/skills/verify/scripts/verify.mjs launch` (preview on 4329); `... stop` when done.

## Requirements and how to check them

| ID | Requirement | How to check |
|---|---|---|
| R1 | Band position is (ln p − ln bottom) / (ln top − ln bottom) on the current settings' lines: 0 on the bottom line, 1 on the top | standing.test; on /power-law/ hover a day and compare the tooltip's lines with the place-in-band figure for a cycle extreme |
| R2 | Below fair the headline reads "Based on this fit, Bitcoin is currently worse than X% of days", X = share of other days higher in the band; above fair "better than X%", X = share lower | standing.test; standing.spec; recompute X with `node -e` from data/prices/btc-usd.json and the latest fit |
| R3 | The ranked day is never in its own comparison set; ties count as neither | standing.test |
| R4 | One row per halving era plus "All days", each with days and today's share in the same direction | standing.spec; era bounds on halving days (data/chain/halvings.json) |
| R5 | Cycle bottoms are listed when below fair, cycle tops when above; confirmed and provisional, never excluded; each with "of days to now" and "of days up to then" | standing.spec; check the 2022 bottom's two figures by hand |
| R6 | The figures follow the settings: typing a param, changing the anchor or preset recomputes them | standing.spec; by hand |
| R7 | A live price newer than the last close is "now" and is named in the detail line; otherwise the last close is | standing.spec (routed rate); by hand with network on |
| R7a | The "since" line names today's place, the day opening the earliest stretch (a year or more) with no day further out than today that at most 10 days further out follow, and its place, those days, and the deepest day of the spell before it (unless that is the since day); no line otherwise. All of it follows the settings and the live price | standing.test ("the lowest (highest) place since"); standing.spec recomputes the stretch and the spell from the line formulas and checks the line in every view; by hand, change nFair and watch the date move. On Dec 7 with a live price of $47,661.93 it read "Apart from Dec 4, Dec 5 and Dec 6, 2026, today's 7.750% is the lowest place in the band since Mar 26, 2017, when it sat at 7.747%. That earlier low spell went down to -9.8%, on Aug 24, 2015." (the date moves with the price) |
| R8 | `/percentile/` redirects to `/power-law/#standing`; the nav lists only Power-law bands; the Percentile module and page are gone | standing.spec; `ls src/modules src/pages` |
| R9 | The home page's power-law entry gives the headline sentence for the last close | home.spec |
| R10 | Accessibility and layout: axe clean; no page overflow at 375 px; tables scroll inside their wrapper | a11y.spec, layout.spec; screenshots |
| R11 | Chart rules and page contract unchanged (tooltip by date, ticks, no shading, zones, dash patterns, ids and data-* hooks) | chart-rules.spec and the rest of the suite |
| R12 | Each gap has a log-slope term (topS, botS; 0 when absent). With topP 0 the top line is exactly 10^a x t^n | properties or bands unit test; controls.spec on Traditional |
| R13 | Traditional matches Bitbo's three lines: fit 10^-17.016 t^5.845, support 0.35x fair, resistance 10^(3.647) x fair-A x t^(5.845 - 0.816) | controls.spec; compare the chart with charts.bitbo.io/long-term-power-law: closes over the resistance line at the tops are 2011 1.02, Dec 2013 1.14, 2017 0.97, 2021 0.64 and 0.54, 2025 0.26, as on Bitbo's chart (the early tops touch or poke through it; the later ones fall well short) |
| R14 | Old links (no topS/botS) restore exactly; new links carry the slopes | urlState.test; open an old link by hand |
| R15 | A slope that makes a line meet fair before 2100 warns with the year (except on Traditional, whose warnings are hidden); lines across fair or each other on any day give no ranking, never NaN | invariants unit test; type topS = -1 by hand |

## Edge cases to try

- A view where today sits exactly at fair: the wording is "better than" (price ≥ fair counts as above).
- A crossing setting (`topC` negative): the page warns; the readout must not throw or show NaN. Note what it shows.
- Live price fetch failing: the readout uses the last close.
- Candles on: the readout is unaffected.

## Results

| ID | Result | Notes |
|---|---|---|
| R1 | | |
| R2 | | |
| R3 | | |
| R4 | | |
| R5 | | |
| R6 | | |
| R7 | | |
| R8 | | |
| R9 | | |
| R10 | | |
| R11 | | |
| R7a | | |
| R12 | | |
| R13 | | |
| R14 | | |
| R15 | | |
