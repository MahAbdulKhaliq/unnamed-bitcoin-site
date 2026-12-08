# Overdrive 2: the home chart in the field, live price pulse, Enlarge motion, and the About page

Owner's requests (2026-12-08), after the first overdrive was committed (782a4ea):

1. Home: draw the power-law chart in the background field, so there is one chart rather than a foreground chart in front of a background one.
2. Home: put a dark, transparent, fading rectangle behind the hero text.
3. Power-law page: pulse the live price green when it rises and red when it falls.
4. Power-law page: animate Enlarge and Shrink on the chart.
5. About: an overdrive pass like the home page. Voltway's About page (voltway-routing.vercel.app/about) is the reference. Leave out GitHub links, because the repo is private.

## Owner decisions (2026-12-08)

| Decision | Choice |
|---|---|
| About direction | **Timeline field.** See D5. |
| Home chart | **Lines in the field.** The field becomes the chart: the top, fair and bottom lines and the price draw in on the field's own log axes, across the full width. The text sits on a fading scrim, and the drift stays subtle. |

## What stays

- Every rule in `docs/plan/overdrive/DESIGN.md`: settings, both themes, motion tokens, the `data-motion=off` kill switch, WCAG AA in both schemes, and no overflow at 375 px.
- About keeps its facts and its credits list (`[data-credits]`, every link). It keeps a single portfolio link, and does not bring back "How it is built": the owner took that out on 2026-12-07 and a test enforces it.
- No new runtime dependencies.

## D1 Home: the chart becomes the field

- **Data.** `index.astro` passes `data-chart` to the canvas as JSON. It holds weekly closes from 2010 plus the last close, and the top, fair and bottom lines every 30 days from 2010 to the last close, as `[ms, price]` pairs. It also passes `today` as `[ms, close]`.
- **Axes.** The field's axes become the chart's axes:
  - x runs from 2009-07-01 to 2030-01-01, so today sits at about 85% of the width and the next halving is still in view;
  - y runs from log10 −2 to 7 ($0.01 to $10M) over the field's plot band.
- **Plot band.** On wide screens (at least 1000 px) the plot band is the whole hero, with a 56 px top inset for the halving labels and 24 px at the bottom. On narrow screens it is the area under the copy: the hero adds a 260 px spacer (`.hero-plot`), and the band is that spacer's rectangle. The text is not stacked over the lines there.
- **Layer order** in `mountDeepField(canvas, halvings, chart?)`:
  1. far specks;
  2. decade lines (labelled at the right edge);
  3. mid specks;
  4. halvings;
  5. **the chart lines** (top, fair and bottom at 1.6 px, then the price at 1.5 px, in `colors()` for the scheme), then **the projections**: top, fair and bottom carried on from today to 2030-01-01 every 30 days, dotted (`[2, 4]`, 1.4 px, 70% opacity). These were added by the owner mid-build (2026-12-08). Each fades in over 0.7 s once its own line has drawn. The canvas label says they are a fitted envelope, not a forecast;
  6. today's amber dot;
  7. near specks.

  The chart lines share depth 0.45 with the decade lines, so price and scale move together and the lines stay readable.
- **Entrance.** With motion on, the lines draw in on the canvas, left to right:
  - top, fair and bottom take 1.1 s each, starting at 0.15 s, 0.27 s and 0.39 s;
  - the price traces from 0.45 s to 2.2 s;
  - the dot lands at 2.1 s (scaling 0 to 1 with a small overshoot), and one ring pulses out over 1.2 s from 2.3 s.

  With motion off, one still frame shows everything fully drawn. `FieldHandle.drawn()` returns the entrance progress from 0 to 1, for the tests.
- **Accessibility.** The canvas becomes `role="img"` with the old chart's label ("Power-law chart: weekly closes since 2010 with the top, fair and bottom lines, to the Dec 6, 2026 close"). The link into the chart is the hero's own "Open the power-law chart". The SVG chart and its link go away.
- **Phones.** The specks thin out to the far and mid layers, and line widths stay at 1.6 px in CSS pixels. The halving labels move down to just above the plot band, below the text, and a label that would run off the right edge is left out.

## D2 Home: the scrim

- **Shape.** `.hero-copy` gets a `::before`, a rectangle behind the copy. It extends `--sp-8` above, 1.5 × `--sp-8` to each side and 2 × `--sp-8` below. (Changed during the build and after QA, 2026-12-08: a narrower, lighter scrim let the lines show through the facts and the link.)
- **Fill.** It is filled with `--bg` at 92% opacity. A CSS mask fades it out on every side: `--sp-8` on the left, from 62% across to the right edge, `--sp-6` at the top, and the last `--sp-8` at the bottom. In dark mode it is a dark scrim; in light mode it is a paper scrim, so the text keeps its contrast in both. The field's foot fade starts at 92% of the hero's height.
- **Rule exception.** This exception to "no gradients" was asked for by the owner (2026-12-08). It is recorded in the root DESIGN.md.
- **Edges.** The radius is 0, with no border and no shadow, so the fade is the only edge.
- **Motion.** On entrance it fades in with the field.

## D3 Live price pulse

- **Colour flash.** `pulsePrice(el, dir)` in `src/lib/motion.ts`. When a live update changes the price, the number's colour flashes to `--c-up` (rise) or `--c-down` (fall), then eases back to its own colour over 1.4 s (ease-out). A soft halo of the same colour (a `text-shadow` at 0 to 10 px) fades with it.
- **Wiring.** It runs together with the digit roll: `showSiteLive` compares the new price with the one before it. The first price has nothing to compare against, so it does not pulse, and neither does an unchanged price.
- **Hook.** The element gets `data-trend="up"` or `"down"` for as long as the pulse lasts, for the tests.
- **Motion off.** No pulse, no attribute, and the text is set plainly.

## D4 Enlarge and Shrink

- **Transition.** `setEnlarged` runs inside `document.startViewTransition` when motion is on and the API exists. `#bands` and `#standing` carry `view-transition-name`s.
- **What moves.**
  - The chart panel's box morphs to its new size (420 ms, `--ease-out`). Its content is never stretched: the larger snapshot shows at full size, clipped by the box as it resizes. Growing shows the new snapshot while the old one fades out over the first 20%. Shrinking shows the old one, which hands over to the new one over the last 30%. (Changed during the build, 2026-12-08: stretched snapshots ghosted.)
  - The readout fades and slides 24 px right on the way out, and back in on the way back.
  - The root does not cross-fade (`::view-transition-old/new(root)` gets `animation: none` for this transition only, using a `pl-enlarge` class on `<html>` for its duration).
- **Chart.** Inside the update callback the chart resizes synchronously (`chart.resize()`), so the new snapshot shows the chart redrawn at its new size.
- **Fallback.** Without the API, or with motion off, the switch is instant, as it is now.

## D5 About: "Timeline field"

- **Hero** (Base `hero` slot): the same `canvas.field` with the deep field. It has no chart, its drift is slower (`calm: true` halves REACH and drift), and it has a scrim like the home page, covering the intro and the figures. Below 720 px the calm field drops its labels, which would otherwise show through the text. The hero holds:
  - the h1 "About" at display size;
  - the lede, which is the first paragraph of "What this is", unchanged ("Unnamed ₿itcoin Site is a portfolio project: …");
  - "It is not a trading tool and it makes no forecasts. The fitted lines describe past prices."
- **Figures row.** Four figures, separated by hairlines (no cards). Each counts up once as it scrolls into view (IntersectionObserver plus `countUp`):
  - "Daily closes": the number of closes;
  - "Cycle extremes fitted": `latestFit(...).extremes.length`;
  - "Halvings so far";
  - "Accounts needed": 0.

  Under them, one note line: "Daily closes from Jul 18, 2010 to Dec 6, 2026." Every figure is computed at build time from the committed data.
- **Timeline.** It is titled "Sixteen years in one line". The number is computed from the first price to the last close, which is the span the line covers. It is an SVG the full content width (`viewBox 1200×240`, stretched to a height of 150–260 px). The stops are round HTML dots placed in percent, so they are never stretched. A stop label past 70% of the width hangs to the left of its tick, so none runs off the edge:
  - the log-price path of the weekly closes, with `pathLength=1`;
  - under it, a time axis whose stops are labelled ticks: the genesis block (2009-01-03), the first price (2010-07-18), the four halvings, and the last close.
  - **Scroll-driven drawing.** With motion on, and where `animation-timeline: view()` is supported, the path draws as the timeline crosses the viewport (`animation-range: cover 5% cover 50%`, longhand properties only, because the minifier folds a shorthand into an invalid one), and each stop fades in as the line reaches it. Elsewhere it draws once on entering view (IntersectionObserver adds `.seen`, and a 2.4 s CSS animation runs). With motion off it is fully drawn.
  - It is `role="img"` with a label that names the stops, and the stops list is real text (`<ol>`).
- **Who built this.** A block with:
  - an "MA" monogram (a 56 px circle, `--btc` ring, ink text);
  - "Mahmood Abdul-Khaliq", with "Developer of Unnamed Bitcoin Site" under it (the same pattern as Voltway's About page);
  - a short first-person paragraph that reuses the existing description ("a personal study of Bitcoin's price history, kept small and kept honest") and adds that every number can be checked against the data and the method;
  - the single portfolio link as a button ("More of my work on my portfolio").

  There is no GitHub link.
- **Credits.** An accordion (`button.acc`, mounted with `mountAccordions`), open by default, so attribution is always visible on load. Its heading shows a muted count ("4 works"). The list is unchanged.
- **Entrance.** The hero copy rises with the home stagger, and the field fades in.

## D5b About, simplified (owner, 2026-12-08, after d4a1355)

The owner: "'Accounts needed 0' is not needed on the about page. Honestly these stats ain't it either. Just make it simpler. I like the graph and the theming but it should be pretty simple and not need a vertical scroll bar on desktop." This replaces D5 where they differ.

- **Gone:** the figures row and its note, the bio paragraph, the "Who built this" heading, the timeline note, the Credits accordion and the scroll-driven drawing.
- **Hero:** two columns from 1000 px. On the left, the h1, the two intro paragraphs (unchanged) and one builder line: a 40 px "MA" monogram, the name, "Developer of Unnamed Bitcoin Site" and the portfolio link. On the right, "Credits" as a plain heading over the unchanged list. One scrim covers both. Below 1000 px they stack.
- **Timeline:** titled as before, with a muted one-line subtitle. It draws once on load (2.4 s from 0.3 s), with the dots and labels appearing as the line reaches them. The graph height is `clamp(64px, 100svh − 700px, 260px)`: the rest of the page measured 651 to 686 px at widths from 1000 to 1920, so the page fits the window at 1280×800, 1366×768, 1440×900 and 1920×1080.
- **Tests:** layout.spec checks there are no figures, the stops, the builder, the credits and no GitHub link, plus a no-scroll test at those four sizes. motion.spec checks the draw-in on load.

## D5c Source link (owner, 2026-12-08)

The repo went public as MahAbdulKhaliq/unnamed-bitcoin-site (MIT for the code). The builder line now ends with two buttons, "My portfolio" and "Source on GitHub" (`REPO_URL` in `src/lib/site.ts`). The portfolio label was shortened from "More of my work on my portfolio" so both fit on one row and the page still fits 1280×800. This replaces the "no GitHub link" rules in D5 and D5b; layout.spec now expects exactly one github.com link.

## D6 Tests

- **home.spec.**
  - The canvas is `role=img` with the "Power-law chart:" label.
  - `__field.chart()` reports four series, the last price point equals the last close, and today's point is at the price line's end.
  - Sampling the canvas pixel at today's dot gives the amber colour.
  - The "Open the power-law chart" link stays.
- **motion.spec.**
  - The home draw-in ends with `__field.drawn() === 1` and the share at its value.
  - The About timeline path ends at dashoffset 0 after scrolling into view.
  - Enlarge with motion on runs a view transition and ends with the right layout.
- **live.spec / settings.spec.** A second routed live rate, higher and then lower, sets `data-trend` to `up` and then `down`. Motion off sets none.
- **layout.spec About.**
  - the portfolio link;
  - credits;
  - no "How it is built";
  - the figures match the data;
  - "Who built this" is present;
  - there is no `github.com` link.
- **a11y** runs on `/about/` and `/` in both schemes, as now.
