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
| R2 | Below fair the headline reads "Bitcoin is currently worse than X% of days", X = share of other days higher in the band; above fair "better than X%", X = share lower | standing.test; standing.spec; recompute X with `node -e` from data/prices/btc-usd.json and the latest fit |
| R3 | The ranked day is never in its own comparison set; ties count as neither | standing.test |
| R4 | One row per halving era plus "All days", each with days and today's share in the same direction | standing.spec; era bounds on halving days (data/chain/halvings.json) |
| R5 | Cycle bottoms are listed when below fair, cycle tops when above; confirmed and provisional, never excluded; each with "of days to now" and "of days up to then" | standing.spec; check the 2022 bottom's two figures by hand |
| R6 | The figures follow the settings: typing a param, changing the anchor or preset recomputes them | standing.spec; by hand |
| R7 | A live price newer than the last close is "now" and is named in the detail line; otherwise the last close is | standing.spec (routed rate); by hand with network on |
| R7a | The "since" line names the day opening the longest stretch (a year or more) with no day further out than today, and the days further out after it (at most 10); no line otherwise | standing.test ("the lowest (highest) place since"); standing.spec recomputes the stretch from the line formulas; on the latest fit on Dec 7 with the live price it read "Apart from Dec 4, Dec 5 and Dec 6, 2026, the lowest place in the band since Mar 24, 2017." |
| R8 | `/percentile/` redirects to `/power-law/#standing`; the nav lists only Power-law bands; the Percentile module and page are gone | standing.spec; `ls src/modules src/pages` |
| R9 | The home page's power-law entry gives the headline sentence for the last close | home.spec |
| R10 | Accessibility and layout: axe clean; no page overflow at 375 px; tables scroll inside their wrapper | a11y.spec, layout.spec; screenshots |
| R11 | Chart rules and page contract unchanged (tooltip by date, ticks, no shading, zones, dash patterns, ids and data-* hooks) | chart-rules.spec and the rest of the suite |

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
