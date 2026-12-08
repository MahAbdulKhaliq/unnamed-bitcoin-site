# Overdrive 2: QA guide

Check the build against [DESIGN.md](DESIGN.md) with no other context.

## Setup

1. Build and serve with `node .claude/skills/verify/scripts/verify.mjs launch`. It serves on http://localhost:4329. Never use port 4321.
2. Stop it with `node .claude/skills/verify/scripts/verify.mjs stop` before running `npm run gate`.
3. Use Playwright with msedge. The suite defaults to reduced motion, so motion checks need `reducedMotion: 'no-preference'`.

## Requirements and how to check them

| # | Requirement (DESIGN) | How to check |
|---|---|---|
| 1 | Home has a single chart. Its lines are drawn on the field canvas, and the SVG chart is gone (D1). | `/`: there is no `svg[data-spark]`. `canvas[data-field]` has `role=img` and a label starting "Power-law chart:". Look at 1440 and 375 in both schemes: the lines are readable, and today's amber dot sits at the price's end. |
| 2 | The lines draw in with motion on; with motion off everything is shown at once (D1). | With motion on, `__field.drawn()` goes from below 1 to 1 within about 3.5 s (the dot's pulse ends at 3.5 s). With reduced motion it is 1 at load. |
| 3 | The lines share the decade lines' parallax and stay aligned with the scale (D1). | Move the pointer to the corners. The $10k decade line and the price near $10k move together. |
| 4 | Narrow screens put the lines under the copy, not behind it (D1). | At 375, the price line's right end sits below the "Open the power-law chart" link. |
| 5 | The scrim sits behind the hero copy and fades to the right and bottom, in both schemes (D2). | Look at it. axe on `/` in light and dark reports no contrast violations. |
| 6 | The live price pulses green on a rise and red on a fall; the first price and an unchanged price do not pulse; with motion off there is no pulse (D3). | Route the live API to give 3 different rates over successive checks (see live.spec). Watch `[data-live-price]`'s `data-trend` and its computed colour mid-pulse. |
| 7 | Enlarge and Shrink morph with a view transition; with motion off the change is instant (D4). | At 1280 px, click Enlarge: `document.documentElement` has class `pl-enlarge` during the transition, the readout leaves, and the chart grows smoothly. The tooltip and ticks are right afterwards. With motion off there is no `pl-enlarge` class. |
| 8 | About: the hero has the calm field and scrim, the h1 "About", and the two existing intro sentences (D5). | `/about/`. Compare the text with the previous page (git show HEAD:src/pages/about.astro). |
| 9 | About figures: closes, extremes, halvings and 0. They count up on view and match the data (D5). | Compare with `data/prices/btc-usd.json` row count, `latestFit` extremes and `data/chain/halvings.json`. |
| 10 | About timeline: drawn by scroll (or once on view), stops in text, fully drawn with motion off (D5). | Scroll slowly in Edge and watch the path. Check that the `<ol>` of stops exists. With reduced motion the dashoffset is 0. |
| 11 | About: "Who built this", one portfolio link, no GitHub link, no "How it is built" (D5). | layout.spec, plus `a[href*="github.com"]` count is 0. |
| 12 | About credits: an accordion, open by default, every link present, animated toggle (D5). | layout.spec credits. Click the heading with motion on and watch it. |
| 13 | Nothing overflows at 375 px; axe AA passes in both schemes; the gate is green. | `npm run gate`. |

## Edge cases

- Switch the theme on `/` and `/about/`: the field lines and the scrim take on the new colours at once.
- Hide the tab during the home entrance, then come back: the entrance finishes and nothing is left half drawn.
- On `/` turn Animations off mid-entrance: everything is fully drawn at once.
- Resize from 1440 to 375 and back: the plot band follows and the lines stay inside it.
- Click Enlarge twice quickly: it ends in a consistent state (`aria-pressed` matches the layout).

## Results

| # | Result | Notes |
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
