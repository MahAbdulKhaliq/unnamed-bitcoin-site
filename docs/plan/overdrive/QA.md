# Overdrive QA

Use this to verify the overdrive work against [DESIGN.md](DESIGN.md) without any context from the build session. Report every gap you find; do not fix anything.

## Setup
- `npm run gate` must pass. It runs tsc, lint, depcruise, vitest, astro check, data, types and Playwright.
- For manual checks: `node .claude/skills/verify/scripts/verify.mjs launch` serves a build at http://localhost:4329. Stop it afterwards with `node .claude/skills/verify/scripts/verify.mjs stop`. Never touch port 4321.

## Requirements and how to check them

| # | Requirement (DESIGN §) | How to check |
|---|---|---|
| 1 | A gear sits at the top right of every page (D3) | Open `/`, `/power-law/`, `/power-law/validation/` and `/about/` at 1440 and 375 px. The gear is the last item on the top bar's first row and is named "Settings". |
| 2 | The panel opens from the gear and closes on Esc, an outside click or a second click (D3) | Do each by keyboard and by mouse. Focus goes into the panel and returns to the gear afterwards. |
| 3 | Theme: System, Light and Dark persist and apply before paint (D1, D2) | Pick Light and reload: no dark flash, and `html[data-scheme=light]`. Pick System, then flip the OS or devtools emulation: the page follows live. |
| 4 | Light mode is complete and passes AA (D2) | Every page in light mode: no dark leftovers (top bar, inputs, tooltips, tables, the chart canvas axes and series). axe runs in the gate for both schemes. |
| 5 | The chart repaints on a theme switch (D2) | On `/power-law/`, switch themes while zoomed. The axes, series, tags, tooltip and crosshair all match the new scheme, and the zoom stays. |
| 6 | The theme reveal is a circle from the gear when motion is on (D2) | Watch the switch: the new scheme grows from the gear. With animations off it is instant. |
| 7 | The animation switch turns all motion off and persists (D5) | Turn it off and reload. Accordions snap, the home page shows its final state, and the field is still. The default follows `prefers-reduced-motion`. |
| 8 | The time zone defaults to local; UTC and any IANA zone are available (D4) | With a live price (real network), the top bar time is local with its abbreviation. Pick UTC, then Asia/Tokyo: the top bar, the status line under the chart and the readout's live label all change in place. Daily close dates do not change. |
| 9 | Accordions animate open and closed (D5) | Toggle every panel on `/power-law/` quickly: no jumps, reversal mid-animation works, and the end state is hidden or shown correctly. |
| 10 | The live price rolls its digits (D5) | With the real network, wait for a live update, or test by routing two rates. Only the changed digits move. |
| 11 | The home Deep field (D6) | At 1440: the field drifts with the cursor, gently. The chart draws in, the dot lands and pulses once, and the share counts up. At 375: no overflow, the hero stacks, nothing is cropped. |
| 12 | Field performance (D6) | Use the devtools Performance panel: about 60 fps while moving the pointer. Scroll the hero out of view and the rAF loop stops. A hidden tab stops it too. |
| 13 | Nothing in the contracts regressed | The gate passes. home, power-law, standing, live and chart-rules specs all pass. |
| 14 | No new runtime dependencies | `git diff package.json` shows no new `dependencies`. |
| 15 | Design rules are kept | No fills on the chart, amber only for today, no uppercase kicker labels, and colours only from tokens or the palette. Grep `.astro` files for hex values outside `theme.ts` and `site.css`. |

## Edge cases and failure paths
- Corrupt `localStorage['ubs.settings']` (for example `{`), or a bogus zone (`Mars/Base`): the site falls back to the defaults with no console error.
- `localStorage` unavailable (a private mode that throws): the settings still work for the session.
- A browser without View Transitions (Firefox): the theme switch is instant and there is no error.
- No `Intl.supportedValuesOf`: the select offers Local and UTC only.
- Switching theme while the settings panel is open: the panel stays open and restyles.
- 320 px width: the panel fits on screen, and the header wraps cleanly.
- Keyboard only: tab to the gear, open it, change each setting, Esc out.

## Results

| # | Result (pass/fail) | Notes |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |
| 4 | | |
| 5 | | |
| 6 | | |
| 7 | | |
| 8 | | |
| 9 | | |
| 10 | | |
| 11 | | |
| 12 | | |
| 13 | | |
| 14 | | |
| 15 | | |
