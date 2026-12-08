# Redesign checklist (branch `redesign/ephemeris`, local only)

Design: [DESIGN.md](DESIGN.md). QA: [QA.md](QA.md). Each phase ends with `npm run gate` green on the branch. Nothing is pushed.

## Phase R1: Shell, tokens, rename
- [x] R1.1 Dark tokens and panel primitive in `src/styles/site.css`. **Done when:** the body background is rgb(15, 18, 22) under both system settings, and axe reports no colour-contrast violations on all pages.
- [x] R1.2 Top bar and titles in `src/layouts/Base.astro`: the name, nav with About, and a price slot. **Done when:** the titles read "Unnamed Bitcoin Site" and "Power-law bands · Unnamed Bitcoin Site", the nav marks the current page, and the dist output has no "Bitcoin research".
- [x] R1.3 Tests updated for the owner decisions (layout.spec dark, chart-drawing muted ticks, home h1). **Done when:** those specs pass.

## Phase R2: Power-law page layout
- [x] R2.1 Page grid with panels §1–§6 in the decided order, plus the validation panel (`Page.astro`). **Done when:** at 1440 px the chart and readout share the first viewport, settings come directly under the chart, and notes sit beside the eras.
- [x] R2.2 Section index with live key figures and the phone strip. **Done when:** every index link targets an existing panel id, the §2 figure equals the headline share after a settings change, and nothing overflows at 375 px.
- [x] R2.3 Readout panel with the band gauge; `renderStanding` splits the tables into §5 and §6 (`ui/standing.ts`). **Done when:** standing.spec passes unchanged (or with selector-only edits), and the gauge tick sits at today's place.
- [x] R2.4 Settings compartments Fair / Top line / Bottom line as fieldsets. **Done when:** controls.spec passes, and a new test finds each input inside its compartment.

## Phase R2b: Owner review of R2 (DESIGN D2b)
- [x] R2b.1 Chart (§1) left, readout (§2) right, compact chart, Enlarge chart button (`Page.astro`). **Done when:** at 1440 px both sit in one row; Enlarge hides the readout and the chart shows 16 year ticks; following #standing while enlarged shows the readout again.
- [x] R2b.2 Accordions on §2–§6. **Done when:** each header button toggles aria-expanded and hides its body; an index link to a closed panel opens it; axe passes.
- [x] R2b.3 Live price in the top bar; `#live-status` moves to §4 Notes. **Done when:** live.spec passes and a routed live rate shows in the top bar with its time.
- [x] R2b.4 Copy trimmed; the lede is in §4 Notes. **Done when:** no panel aside or lede remains above the chart, and the legend, zoom hint and method note are shorter.
- [x] R2b.5 Legend toggles (`PowerLawChart.ts` `setHidden`, legend buttons). **Done when:** a test hides each toggle's datasets and labels and shows them again, and price and candle entries are not buttons.
- [x] R2b.6 Dark-plot colours and the gauge gradient (`theme.ts`). **Done when:** a unit test holds every series colour at 3:1 or more against the plot.
- [x] R2b.7 Earlier candle source: research, then the owner decides. **Done when:** the owner has the options and picks one, or none. Owner, 2026-12-08: none; keep the close line before Aug 2011.

## Phase R3: Chart finish
- [x] R3.1 COLORS retuned for the dark plot (`theme.ts`), at least 3:1 against the plot. **Done when:** a unit test checks the contrast of each colour, and chart-rules.spec passes.
- [x] R3.2 Right price axis, axis price tags and today's guide (a new `src/lib/chart/axisTags.ts`). **Done when:** a test reads the tags' values from the chart, they match `bands()` at the latest day and the last price, and no fill is added inside the plot area.
- [x] R3.3 Crosshair date and price labels on the axes. **Done when:** a hover test shows the date label equal to the tooltip title.

## Phase R3b: Owner requests after R3 (DESIGN D3b)
- [x] R3b.1 Headline ranks against the last 3 halving eras (`model/standing.ts` `recent`, `RECENT_ERAS`), with an all-days note under the gauge; home uses the same share. **Done when:** a unit test checks `recent` opens at the third-last halving, and standing.spec and home.spec match an independent count since that halving.
- [x] R3b.2 "See By halving era" link in §2. **Done when:** a test closes §5, follows the link, and §5 is open and in view.
- [x] R3b.3 Halving dates as vertical lines, past dashed and estimated fainter, toggled from the legend (`halvings` ChartGroup). **Done when:** a test reads the drawn halving days (past plus the projection's future halvings), the legend button empties them and brings them back, and chart-rules still passes.
- [x] R3b.4 Enlarge chart is an icon button (expand/contract arrows), named "Enlarge chart" with aria-pressed. **Done when:** power-law-layout.spec shows no visible text, a visible icon, and the toggle still works; axe passes.

## Phase R4: Home, validation, About
- [x] R4.1 Home live summary with a small SVG chart. **Done when:** home.spec passes, the summary share matches the power-law headline, and the chart links to /power-law/.
- [x] R4.2 Validation page in panels. **Done when:** validation.spec passes (each scheme a numbered panel, §1 Walk-forward and §2 Leave one cycle out, its header giving the typical bottom and top misses; every fold and summary still on the page), a11y and layout specs pass, and the gate passes.
- [x] R4.3 About page linking to the portfolio. **Done when:** /about/ returns 200, it is in the nav, its link goes to https://mahabdulkhaliq.github.io/, and axe is clean.
- [x] R4.4 Owner requests after R4.1: home drops the power-law module block and its repeated sentence, and the lede says more studies will come; the ₿ site mark; About drops "How it is built" and gains Credits; §4 Notes explain the conservative Latest fit and that its lines move. **Done when:** home.spec (accessible name stays "Unnamed Bitcoin Site", no power-law block), layout.spec (five credit links, no "How it is built") and power-law-layout.spec (note figures match `bands()` for both fits at the last close) pass, and axe is clean.
- [x] R4.5 Typeset pass: IBM Plex Sans across pages and the chart canvas, retuned type roles (DESIGN D5). **Done when:** the face loads (document.fonts reports Plex for the body), every page reads at 1440 and 375 px with the top bar on one row on phones, the impeccable type scan is clean, and the gate passes.
- [x] R4.6 Candles in the chart header, Show uncertainty removed, "Personal (latest fit)", orange initials (DESIGN D6). **Done when:** controls.spec (no uncertainty text or p5/p95 lines, even from an old u=1 link; candle settings in the chart's group and round-tripped in the URL; Reset keeps them), candles.spec, home.spec (initials U, ₿, S in rgb(247,147,26) in h1 and top bar) and standing.spec pass, and the gate passes.
- [x] R4.7 Bootstrap removed from the build; the readout links to both tables (DESIGN D7). **Done when:** vitest and the data check pass without bootstrap.json, power-law-layout.spec opens each panel from its link with matching names, and the gate passes (ad4d241).
- [x] R4.8 §4 cycle table beside §5 era table, §6 notes full width, wrapping table headers (DESIGN D7). **Done when:** power-law-layout.spec checks the section numbers, the side-by-side boxes, the notes width, no sideways scroll in either table and a two-line header; a11y.spec passes; the gate passes.
- [x] R4.9 Onboarding pass (DESIGN D8): halvings split and off by default, price line toggle, projected ranges to 31 Dec, axis tags follow the view, lede. **Done when:** unit tests pin the Q4 projection rule; power-law-layout/chart-finish specs check both halving toggles start off, the price-line toggle hides the guide, and zoomed tags equal the lines and close at the view's last day; the gate passes; looked at in the browser at 1440 and 375. Not committed (owner review first).

## Phase R5: Finish
- [ ] R5.1 `impeccable first-viewport` captures (desktop and mobile), plus `detect --json` fixes. **Done when:** the captures are valid and the detector findings are fixed or passed on.
- [ ] R5.2 The impeccable finish reviewer ships, or its fixes are applied and the verdict is resolved.
- [ ] R5.3 DESIGN.md and `.impeccable/design.json` written by the documenter, after the owner chooses refresh, overwrite or merge.
- [ ] R5.4 The qa-reviewer runs against QA.md; its gaps are fixed and re-checked.
- [ ] R5.5 PRODUCT.md updated: dark only, the About page, the redesign done. The owner reviews it locally on the verify preview. **Done when:** the owner says merge, or asks for changes.
