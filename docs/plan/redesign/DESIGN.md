# Redesign: Ephemeris (dark research almanac)

Owner decisions, 2026-12-07:
- **Name:** rename the site to "Unnamed Bitcoin Site". The name is the only joke; the copy stays plain.
- **World:** after three rounds the owner chose **Ephemeris**, and the site is dark. The chart must look professional, at the level of a charting site like TradingView. The page is research-first, and everything it shows today stays.
- **Power-law page order:** chart and readout side by side, then Model settings directly under the chart, then Notes on the chart, then By halving era. Cycle bottoms follow.
- **Settings:** the candle toggle and candle size stay. The fitted numbers are grouped in one compartment each for Fair, Top line and Bottom line.
- **About page:** new, linking back to the owner's portfolio (https://mahabdulkhaliq.github.io/).
- **Where the work happens:** on a local branch (`redesign/ephemeris`), tested locally. Nothing is pushed or deployed until the owner has looked at it.
- **Home page:** a live summary, with today's standing and a small chart that link into the power-law page.
- **Must not feel:** playful, sparse, or built on unfamiliar controls.

The direction contract (thesis, palette, first viewport) is in `.impeccable/surfaces/src-modules-power-law-page-astro.md`. This file is the build plan.

## What stays exactly as it is
- **Chart rules:**
  - the tooltip matches every series by date;
  - x ticks are years on 1 January;
  - no shaded areas;
  - the price line is coloured by zone;
  - the dash patterns are unchanged;
  - `window.__powerLaw`, `#pl-data` and `#tt` keep working.
- **Controls:** every control keeps its name, label text, behaviour and URL state. The labels are Preset, Bottom anchor, Show uncertainty (p5 to p95), Candles (Bitstamp OHLC), Candle size, Reset, and the eight parameter labels. Only their grouping and styling change.
- **Figures and wording:**
  - "Based on this fit, …";
  - "fitted envelope, not a forecast";
  - the footer credits and "Not financial advice";
  - noindex.
- **Accessibility:** WCAG 2.1 AA (axe), keyboard-operable controls, and no page overflow at 375 px outside scrolling tables.
- **Unchanged parts:** the data, the model and the tests of numbers.

## D1 Shell and tokens (all pages)
- **Dark only:**
  - `color-scheme: dark`; the light tokens are removed.
  - Ground #0f1216, panel #141920, seam #252d36, ink #dfe4ea, secondary ink #b9c2cc and muted #8693a1. The muted colour must reach 4.5:1 on both the ground and the panel; adjust it if a check fails.
  - The owner change replaces "light and dark follow the system".
- **Top bar:**
  - site name "Unnamed Bitcoin Site";
  - page links (Home, Power-law bands, Validation, About);
  - on the power-law page, the live price in amber with its time. Elsewhere it shows the last close.
  - The bar is sticky and 48 px tall.
- **Titles:** `<title>` reads "Unnamed Bitcoin Site" on home and "<Page> · Unnamed Bitcoin Site" elsewhere.
- **Panel:** a section with a 1px seam border and a 4px radius on the panel colour. Its header strip carries the section number (§n, muted), the title and an optional right-aligned note. There are no shadows.
- **Type and figures:** a system sans; tabular figures in tables, inputs, tags and the readout. The scale stays 12, 13, 14, 16, 18 and 22 px, with 26 px for the readout headline.
- **Amber #f2b134:** reserved for today. It is used for the live or last price in the top bar, today's axis tag and guide line, the headline share, the gauge tick and the active index entry. Nothing else uses it.
- **Footer and staleness:** the footer keeps its text. The stale notice becomes a panel with a warning border.
- **Wide pages:** the max width rises from 1200 to 1440 px.

## D2 Power-law page layout
- **Desktop grid** (≥1100 px):
  - Left column, 200 px: the section index. It is sticky under the top bar.
  - Main area:
    - §1 Power-law bands (chart panel, 2/3) beside §2 Where Bitcoin stands (readout panel, 1/3);
    - §3 Model settings, full width;
    - §4 Notes on the chart, 2/3, beside §5 By halving era, 1/3;
    - §6 Cycle bottoms (or tops) on these lines, full width, with the method note;
    - a validation link panel.
- **Section index:**
  - Each entry is a link to its panel with a live key figure:
    - §1 the fit date;
    - §2 "worse/better than X%", in amber;
    - §3 the preset name;
    - §4 "provisional low" when there is one;
    - §5 the number of eras;
    - §6 the number of extremes;
    - Validation, typical misses.
  - Its nav landmark is "Sections".
  - Below 1100 px it becomes a horizontal scrolling strip under the top bar.
- **Readout (§2):**
  - the headline sentence (unchanged text);
  - a band gauge (bottom line 0% → top line 100%, with a tick at today's place, clamped visually to the ends, with labels);
  - the since line;
  - the detail line;
  - the method note.
- **Tables move out:** `renderStanding` takes a second container. The era table goes to §5, and the cycle table goes to §6 with its heading.
- **Model settings (§3):**
  - A first row: Preset, Bottom anchor, Show uncertainty, Candles, Candle size, Reset.
  - Then three `fieldset` compartments with legends: **Fair** (exponent, coefficient), **Top line** (gap exponent, gap coefficient, gap slope) and **Bottom line** (gap exponent, gap coefficient, gap slope).
  - The warnings list sits under the compartments.
  - The input names and labels are unchanged; the `<code>` key stays under each label.
- **Under the chart:** the live status, candle hint, zoom hint and Reset zoom stay. The legend sits in the chart panel's foot.
- **Phones (375 px):**
  - The panels stack: chart, readout, settings, notes, eras, cycles.
  - The compartments stack.
  - The chart panel keeps its 436 px height.

## D2a As built (2026-12-08): deviations from D2
- **Readout above the chart, not beside it.** The year-tick tiers go by canvas width (16 ticks from 960 px). A chart at two thirds of the main column would drop every desktop below 1440 px to 7 ticks. The readout is a full-width strip (§1) above a full-width chart (§2); both still share the first viewport at 1440 x 900. The numbering follows page order: §1 Where Bitcoin stands, §2 Chart, §3 Model settings, §4 Notes, §5 By halving era, §6 Cycle bottoms or tops.
- **Index breakpoint 1280 px, not 1100 px.** Below 1280 px the index is a scrolling strip above the panels. The measured tick boundaries are now 1026 px (16 ticks from there up) and 375 px (7 ticks); chart-rules rule 2 tests 1280, 1279, 1026, 1025, 375, 360 and 320.
- **Validation is an index entry linking to its page**, not a panel; the notes (§4) keep the walk-forward figures and the link.
- **Compartments stack**, one per line, with exponent, coefficient and slope in aligned columns, so the full fitted numbers stay readable.
- **§4 and §5 split evenly** from 1100 px: the era table needs more than a third of the column.
- **The top bar is not sticky.** The sticky index does the in-page wayfinding.
- **On phones the chart panel bleeds to the screen edges**, as the old chart did, so 375 px keeps 7 ticks.

## D2b Owner review of R2 (2026-12-08): back to the mockup, with fewer words
Supersedes D2a's first bullet and its numbering.
- **Chart first, readout beside it.** §1 Chart (left) and §2 Where Bitcoin stands (right, about 330 px) share a row from 1100 px; below that they stack, chart first. The chart is compact by default (480 px tall). An **Enlarge chart** button (aria-pressed, shown from 1100 px) hides the readout and gives the chart the whole row at 576 px; following a link to §2 shrinks it back. Measured trade-off: the compact chart is under 960 px wide on every desktop, so it shows the 7-year tick tier; enlarged, it shows 16. The tier rule itself is unchanged.
- **Numbering:** §1 Chart, §2 Where Bitcoin stands, §3 Model settings, §4 Notes on the chart, §5 By halving era, §6 Cycle bottoms or tops.
- **Accordions:** every panel except the chart can be collapsed from its header: a button inside the h2, with aria-expanded and aria-controls, so the heading keeps its role. All open by default; an index link or a hash opens its panel.
- **Live price in the top bar,** beside the last close: the live price in amber with its UTC time; the close turns to plain ink when a live price shows. The full data status (sources, update times, failures) moves into §4 Notes as the `#live-status` line.
- **Fewer words.** The page lede moves into §4 Notes. Panel asides go. Legend entries, the zoom hint and the readout method note are shortened. Sentences that carry figures (the headline, since and detail lines) are unchanged.
- **Legend toggles.** Under the chart, each line and marker entry is a toggle button (aria-pressed) that hides or shows its series with its labels, whiskers and tooltip rows: Top, Fair, Bottom, cycle tops and bottoms, provisional and projected markers, first close above the top line, projected date ranges, excluded points. Price, live price, candles and the dashed-line key are not toggles.
- **Colours (from D3, done early):** a near-ink price line and brighter top, fair and bottom lines for the dark plot, each at least 3:1 against #11161c.
- **Gauge gradient:** the band gauge runs from the bottom line's colour to the top line's colour, with today's amber tick outlined in the panel colour.
- **Earlier candles: none (owner, 2026-12-08).** No free source with clear terms covers Jul 2010 to Aug 2011: Coin Metrics' free tier has no OHLC that early, CoinDesk/CryptoCompare and CoinGecko bar display, Yahoo starts in 2014, bitcoincharts' Mt.Gox trades have no published licence, and the Kaggle daily sets have unclear provenance. Before Bitstamp's first candle the chart keeps the daily close line.

## D3 Chart finish
- **Colours:** COLORS are retuned for the dark plot (#11161c):
  - price grey;
  - top orange, fair green, bottom blue;
  - excluded grey;
  - candle up and down green and red.
  - Each needs at least 3:1 against the plot. `theme.ts` stays the one place they live.
- **Right price axis:** the y axis moves to the right side.
- **Axis price tags:** a plugin draws filled tags on the right axis for the top, fair and bottom lines at the latest day, plus today's price in amber.
  - Each tag shows its formatted price, in dark text on the line colour.
  - When tags would overlap, they stack and keep their order.
  - Tags are drawn outside the plot area, so the no-shading rule (no fill inside the plot) holds.
  - A dotted amber guide runs across the plot at today's price.
- **Crosshair:** a date label sits on the x axis and a price label on the y axis at the cursor. They are drawn on the canvas in the crosshair colour with dark text, and show only while the tooltip shows.
- **Gridlines:** quieter on the dark plot, using the seam colour.

## D3b Owner requests after R3 (2026-12-08)
- **Headline over recent eras.** The headline share ranks today against the days since the start of the last 3 halving eras (from the 2016 halving), leaving out the first era's extremes. A note under the gauge gives the share against every day. The home summary uses the recent share.
- **Era link.** §2 ends with a "See By halving era" link that opens §5 if it is closed and scrolls to it.
- **Halving lines.** Each halving is a vertical line on the chart, drawn under the series: past halvings dashed, estimated future ones (from the selected projection) fainter and dotted. A legend entry, "Halving (fainter: estimated)", toggles them.
- **Enlarge as an icon.** The Enlarge chart control is a 28 px icon button (arrows out; arrows in while enlarged), keeping the name "Enlarge chart" and aria-pressed; its tooltip says Enlarge or Shrink.

## D5 Typography (owner, 2026-12-08)
- **Face:** IBM Plex Sans, variable (100 to 700), self-hosted from `@fontsource-variable/ibm-plex-sans` (OFL). The CSS declares each subset by unicode-range, so pages fetch only Latin (45.7 KB, preloaded) and Latin Extended when used. An Arial fallback is set to Plex's vertical metrics so the swap moves little. Plex has no ₿ glyph; the site mark's ₿ comes from the system symbol font.
- **One family, five roles:** meta 12 px (table headers, §, asides, index figures); data and controls 14 px (tables, top-bar meta, footer); notes 15 px with line height 1.6; body 16 px; panel titles 15 px at 600; section h2 19 px; display 23 px (readout and home headlines) and 30 px (h1). Body runs at weight 420 on the dark ground; headings at 600.
- **Canvas:** chart ticks, marker labels, axis tags and crosshair labels use the same family (`FONT_FAMILY`/`canvasFont` in `theme.ts`); the chart redraws once the face has loaded. Axis ticks drop from 12 to 11 px: Plex figures at 12 px left the 16 year ticks 2.2 px apart at 1026 px, under rule 2's 3 px. The 16-tick tier now starts at a 1000 px canvas, not 960 (2026-12-08): Linux CI measured 2.99 px at 960, so the window boundary is 1066 px. Likewise the 5-tick phone tier now runs to a 380 px canvas, not 350 (Linux CI: 2.42 px at a 375 px phone), so phones under 396 px show 5 year labels.
- **Phones:** Plex is wider than the system face, so the top bar keeps one price: the live price when it shows, otherwise the close without its date.

## D6 Owner requests after the typeset pass (2026-12-08)
- **Candles are chart settings.** The Candles checkbox and Candle size select sit in §1's header beside the expand icon (a "Chart settings" group). They stay fields of form#controls through the form attribute, so the URL keeps c= and cs=. Reset in Model settings restores the model and keeps them.
- **Show uncertainty removed** (owner: buggy). Gone from the page: the checkbox, the dotted p5/p95 lines and tooltip ranges, the note, the u= URL field (old links ignore it) and the bootstrap points in the page data. The build no longer writes bootstrap.json either (owner, D7).
- **Preset renamed:** "Latest fit" is shown as "Personal (latest fit)" in the preset select, the section index, the chart notes (§6) and About. Its value stays `latest`.
- **Site name initials in Bitcoin orange** (#f7931a, token --btc) wherever the name is drawn: top bar, home h1, About's first sentence. Only the name uses --btc; amber stays today's.

## D7 Owner requests after R4.6 (2026-12-08)
- **No uncertainty in the build.** The nightly build stops computing bootstrap bands: bootstrap.json, its schema and check, and the quantile and bootstrap helpers are removed.
- **Two See links.** The readout ends "See ‘By halving era’ and ‘Cycle bottoms on these lines’". The second link carries the cycle table's own title (tops when above fair) and opens that panel.
- **Tables side by side, notes below.** §4 is the cycle table and §5 the era table, side by side from 1100 px. §6 Notes on the chart takes the full width under them, and its paragraphs run the panel's full width (no 72ch measure there), so they take less height. Table headers wrap onto two or more lines, so neither table scrolls sideways in its half of the row.

## D4 Other pages
- **Home:**
  - The h1 is "Unnamed Bitcoin Site", plus the one-paragraph lede.
  - A live summary panel holds the headline share from `standing()` at the last close, today's close, fair and place in the band, and a small static SVG chart. The chart shows the closes since 2013 and the three lines on log axes, with no fill, and links to /power-law/.
  - The module list shows only modules the summary panel does not cover (owner, 2026-12-08): none yet, so it is hidden. The power-law figure line under it is gone, as it repeated the panel's headline.
  - The lede says more Bitcoin studies will join over time (owner, 2026-12-08).
  - The name is drawn as "Unnamed ₿itcoin Site" (U+20BF) in the top bar and the h1 (owner, 2026-12-08). Screen readers, the page title and the tab keep "Unnamed Bitcoin Site": the mark is aria-hidden beside an sr-only plain name.
  - As built (2026-12-08): the panel "Where Bitcoin stands" ranks the last close at build time (the top bar carries the live price). The chart is `src/lib/chart/sparkline.ts` (unit-tested): weekly closes and the three lines every 30 days, decade gridlines, years 2013 to 2025, and today in amber. The link takes its name from the chart image (role=img), which keeps axe clean.
- **Validation:** the same shell. Each scheme is a numbered panel; the tables are unchanged in content and keep their data hooks.
- **About:** /about/ in the same shell.
  - It covers what the site is, a portfolio project kept as a personal study. "How it is built" was dropped (owner, 2026-12-08): that belongs on the portfolio page.
  - A Credits panel (owner, 2026-12-08): Bitbo's long-term power law chart; Giovanni Santostasi (X and Reddit), the power law's original discoverer; Betirement, whose conservative top model gave the idea of a more conservative power law (the Latest fit itself is the owner's own); btcpowerlaw.nl.
- **Power-law Notes (owner, 2026-12-08):** two notes in §4. Latest fit is the conservative model: it leaves out the 2011 cycle and fits only the cycles after the first halving, and its fair line sits below the traditional power law (exponents and both fair prices at the last close, computed at build). The lines move: the fit is redone after each close and passes through the latest low, which can look like moving the goalposts; the validation page scores each fit only on cycles after its data.
  - It links to the portfolio and carries the footer disclaimer.
  - The copy is plain and goes to the owner for approval.
  - About appears in the nav but is not in the module registry.

## Tests that change (owner decisions)
- layout.spec "light and dark mode follow the system setting" → "the site is dark in either system setting".
- chart-drawing.spec "a light/dark switch recolours the axes" → "axis ticks use the theme's muted colour".
- home.spec h1 → "Unnamed Bitcoin Site".
- New checks:
  - the settings compartments group the right inputs;
  - the section index links to every panel and its §2 figure matches the headline;
  - axis tags show the top, fair and bottom at the latest day and today's price;
  - /about/ links to the portfolio and is in the nav;
  - home has the summary chart linking to /power-law/.

## Out of scope
New data or model changes, a light theme, pushing or deploying, and the CAGR or other future modules.

## D8 Onboarding pass on the power-law page (owner, 2026-12-08)
Goal: a first-time visitor understands today's place between the lines without a walkthrough; the owner keeps every control.
- **Halvings are two legend toggles, both off by default:** "Halving" (past, dashed) and "Next halvings (estimated)" (dotted, fainter). The estimate is the mempool.space block-time forecast already in halvings.json.
- **The horizontal price line is a legend toggle** ("Price line"), on by default. The tags and the live point stay.
- **Projected ranges lean to the end of Q4:** each projected range keeps its start and ends on 31 December of the year its latest date falls in; the marker sits at the later of the measured mean (halving + mean offset) and the middle of the stretched range (owner chose "stretch to Dec 31"; the mean floor keeps a marker from moving earlier). Chart only, and only for the measured projections: the Prototype preset keeps reproducing the prototype's fixed +500/+830-day markers, and validation does not use projections.
- **Axis tags follow the view:** top, fair, bottom and price tags show their values at the last visible day that has a price (the right edge of a zoom, or today in the default view). The price tag and its line stay amber only when that day is today; earlier, they take the price line's colour.
- **A one-line lede under the title** says what the chart shows and how to read it; the zoom hint stays.
