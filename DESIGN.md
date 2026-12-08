---
name: Bitcoin research
description: A quiet, chart-first research notebook for Bitcoin's price history, in light and dark.
colors:
  paper: "#fcfcfb"
  paper-raised: "#ffffff"
  ink: "#0b0b0b"
  ink-soft: "#52514e"
  ink-muted: "#6c6b66"
  hairline: "#e1e0d9"
  plot: "#f4f3ef"
  range-bar: "#cfcdc4"
  caution: "#a86d0a"
  danger: "#b3261e"
  focus: "#2a78d6"
  night: "#1a1a19"
  night-raised: "#262624"
  night-ink: "#ffffff"
  night-ink-soft: "#c3c2b7"
  night-ink-muted: "#898781"
  night-hairline: "#2c2c2a"
  night-plot: "#232322"
  night-range-bar: "#55544f"
  night-caution: "#e0a640"
  night-danger: "#f2b8b5"
  night-focus: "#7fb0ec"
  series-price: "#888780"
  series-top: "#eb6834"
  series-fair: "#008300"
  series-bottom: "#2a78d6"
  series-excluded: "#b4b2a9"
typography:
  headline:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  title:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  lede:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.5
  micro:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "2px"
  md: "6px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
components:
  nav-link:
    textColor: "{colors.ink-soft}"
    typography: "{typography.lede}"
  nav-link-current:
    textColor: "{colors.ink}"
    typography: "{typography.lede}"
  input:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  stale-notice:
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  table-header:
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
---

# Design System: Bitcoin research

## Overview

**Creative North Star: "The Lab Notebook"**

A working researcher's notebook: plain paper, careful handwriting, one good chart per page, and the method written beside the result. Nothing on the page sells. The chart and the numbers carry the page; the chrome steps back until it's nearly gone. Density is moderate: a reader on a phone gets the same facts as on a desktop, in a single column.

The system is built for two readers at once: the owner checking today's position quickly, and a future visitor (a reviewer or peer) who needs to follow the method without a walkthrough. So the hierarchy runs result first, then the method in quieter type, then the full numbers in tables.

**Key Characteristics:**
- Warm off-white paper and warm near-black night; neutrals lean faintly yellow, never blue-grey.
- Colour is reserved for data. The interface itself is ink, grey and hairlines.
- One sans-serif system stack, six sizes (12 to 22px), weight 600 for every heading.
- Flat: no cards, no fills on the chart, one shadow (under the tooltip). Structure comes from hairlines and spacing.
- Light and dark follow the system setting, and the chart re-reads the theme live.

## Settings, themes and motion (2026-12-08)

The overdrive pass ("Deep field") supersedes the older notes below where they disagree. Full spec: [docs/plan/overdrive/DESIGN.md](docs/plan/overdrive/DESIGN.md).

- **Top bar on phones** (720 px and below; owner, 2026-12-08). One row: the menu button at the left, the name, both prices stacked (the live price in amber over the last close in grey, each with a small "live" or "close" label, dropped under 360 px) and the gear. The nav folds into a menu under the bar, one link per 48 px row with a dot at the left of the current page. It opens and closes with `slide()` on an ease-in-out curve, at once with Animations off, and closes on Esc, a tap outside, or widening past 720 px. Up to 900 px the bar keeps one price, so the tablet nav keeps its room. Touch screens get 44 px targets and 16 px fields.
- **Live price in the top bar** (every page). The layout starts the Coin Metrics feed (`onLive` in `src/lib/live.ts`) and shows the live price beside the last close. The power-law page subscribes to the same feed, so each check is made once per page.
- **Settings.** The gear at the right of the top bar opens a popover with Theme (System, Light, Dark; System by default), Animations (on, unless the device asks for reduced motion), and Time zone for live price times (Local by default; UTC or any IANA zone). `src/lib/settings.ts` owns them; `boot()` runs inline in the head, so `html[data-scheme]` and `html[data-motion]` are set before first paint.
- **Two schemes.** Dark tokens on `:root`; light ("warm paper", ground #f6f4ee, ink #16181b, today amber #8a6500) under `html[data-scheme=light]` in `src/styles/site.css`. Series colours come from `PALETTES` in `src/lib/chart/theme.ts`, one per scheme, each 3:1 against its plot; server markup uses `var(--c-top)` and friends (`SERIES_VAR`), the canvas uses `colors()` and repaints on a theme change.
- **Motion tokens.** `--ease-out` (exponential), `--ease-spring` (light overshoot via `linear()`), `--dur-1/2/3` (160/280/480 ms). `html[data-motion=off]` turns every transition and animation off; scripts check `motionOn()`. Helpers in `src/lib/motion.ts`: `slide` (accordions), `rollText` (the live price's changed digits), `countUp` (headline shares).
- **One authored moment per page.**
  - **Home:** the deep field (canvas, neutral inks, drifting with the pointer by depth, running only on screen) *is* the chart (2026-12-08, overdrive 2). The top, fair and bottom lines and the price draw themselves in on the field's own log axes. The three lines then carry on dotted to 2030 (a fitted envelope, not a forecast). Today's dot lands with one pulse and the share counts up. There is no foreground chart box.
  - **Power-law:** the share counts up and the gauge tick slides. The live price flashes green on a rise and red on a fall (`pulsePrice`, the candle colours). Enlarge and Shrink are a view transition: the chart is revealed unstretched while the readout slides aside.
  - **About:** one desktop screen with no vertical scroll (owner, 2026-12-08). A calmer deep field sits behind the intro, the builder line and the credits list, side by side. Under it, "N years in one line" draws the whole price history once on load, and the graph takes whatever height is left (`100svh − 700px`, 64 to 260 px).
  - Full spec: [docs/plan/overdrive-2/DESIGN.md](docs/plan/overdrive-2/DESIGN.md).
- **Rule exceptions, deliberately:**
  - The settings popover is the one floating surface besides the tooltip, so it carries a soft shadow.
  - The deep field fades out with a mask at its foot.
  - The home and About heroes put a scrim behind their text (owner, 2026-12-08). It is the page ground at 88% opacity, masked to fade out on every side. It is the only gradient on the site, and it never sits on a chart's plot.
  - The No Shading Rule still holds on every chart.

## Colors

A warm neutral ground with a small, fixed data palette; the interface owns no accent colour of its own.

### Primary
- **Data Orange** (series-top): the top line, cycle tops and the "close above the top line" price zone. The most attention-grabbing hue, so it marks the rarest state.
- **Data Blue** (series-bottom): the bottom line, cycle bottoms, the "close below the bottom line" zone, and the bottom-line side of "Where Bitcoin stands". It doubles as the light-mode focus ring.
- **Data Green** (series-fair): the fair-price line only.

### Neutral
- **Paper / Night** (paper, night): the page ground. Night is pinned by a test and must not drift.
- **Raised Paper** (paper-raised, night-raised): form fields and the chart tooltip, one step off the ground.
- **Ink, Soft Ink, Muted Ink** (ink, ink-soft, ink-muted and night variants): body text; ledes, notes and the inactive nav; table headers, axis labels and underline colour.
- **Hairline** (hairline, night-hairline): every divider, the chart grid and table rules.
- **Plot Ground** (plot, night-plot): the panel behind the power-law chart, one step off the page so the plot reads as its own surface.
- **Range Bar** (range-bar, night-range-bar): kept for range bars; unused since the Percentile page was retired (2026-12-07).
- **Price Grey and Excluded Grey** (series-price, series-excluded): the price line between the bands, and excluded extremes.

### Signals
- **Caution** (caution, night-caution): the stale-data notice border only.
- **Danger** (danger, night-danger): parameter warnings when a setting crosses the lines.

### Named Rules
**The Data Owns Colour Rule.** Hue appears only where it encodes data or a warning. Headings, links, buttons and navigation stay in ink and grey.

**The One Palette Rule.** Series colours live in one place, `COLORS` in `src/lib/chart/theme.ts`; the canvas, the key and the tests read them from there. Don't copy them into CSS.

## Typography

**Body Font:** the system UI stack (system-ui, -apple-system, Segoe UI, sans-serif)

**Character:** The reader's own system font: native, legible, no download, no personality competing with the chart.

### Hierarchy
- **Headline** (600, 22px, 1.25, −0.01em, balanced wrap): the page title, once per page.
- **Title** (600, 18px, 1.3): section headings, 32px above, 4px below, so each section hangs from its title.
- **Body** (400, 16px, 1.5): the headline facts; key figures in 600 with tabular numerals.
- **Lede** (400, 14px, 1.5, soft ink, 72ch measure): the page introduction and module summaries.
- **Label** (600, 13px): table headers in muted ink, h3 sub-sections, notes at 400.
- **Micro** (400, 12px): chart axis labels, the chart key and the tooltip. Marker labels on the chart are 11px at every width.

### Named Rules
**The Tabular Numbers Rule.** Every column or inline figure a reader might compare uses tabular numerals and right alignment in tables.

**The No Kicker Rule.** No eyebrow labels, uppercase tracked group labels or decorative small caps. Groups in the chart key use sentence case.

## Layout

A single centred column, max 1200px, padded 16px (8px under 600px). Reading text holds a 72ch measure; charts and the settings grid use the full column. Tables scroll sideways inside their own wrapper. (The percentile range charts, which capped at 880px, went with the Percentile page on 2026-12-07.)

Spacing follows a 4px scale (4, 8, 12, 16, 24, 32). Table cells keep a tighter 3px by 14px padding for dense numeric rows. 32px separates sections, 16–24px separates blocks within one, 4–8px ties a heading or label to its content.

Responsive behaviour changes the content, not the layout: under 960px the chart uses smaller markers, shorter projection labels and fewer year ticks; tables scroll sideways inside their own wrapper, and nothing else may overflow at 375px.

## Elevation & Depth

Flat. Depth is one tonal step: raised paper behind inputs and the tooltip. Everything else is separated by 1px hairlines and space. The one shadow in the system sits under the chart tooltip, because it floats over the plot.

### Shadow Vocabulary
- **Tooltip lift** (`box-shadow: 0 2px 8px rgba(0,0,0,.15)`): the chart tooltip only.

### Named Rules
**The No Shading Rule.** Nothing on the chart is filled: no bands, no area shading, no boxes. A test probes four empty pixels to keep it that way. The one exception is candles: each body is filled (green up, red down), because it marks one candle's open-to-close move, not an area. Candles appear only when the reader switches them on. Their size is the reader's choice under "Candle size": daily, weekly, monthly, or "Fit the zoom" (the default), which draws daily or weekly where each is at least 3 px wide and monthly otherwise, the default view included.

## Shapes

Small, calm corners: 6px on inputs, buttons, the stale notice and the tooltip; 2px on the focus ring. Rules are 1px hairlines; the one 2px line is the current-page underline in the nav. Chart markers carry the shape language of the data: filled circles for confirmed extremes, hollow for provisional or projected, triangles for the first breach, a bracketed whisker for a projected date range, a hollow ring at the end of a dotted line for the live price, and (when switched on) daily candles: hollow body for an up day, filled for a down day, dashed while the day is still trading.

## Components

### Navigation
- **Style:** the site name in 600, then module links in 14px soft ink, separated from the page by a hairline.
- **States:** hover goes to ink; the current page is ink, weight 500, with a 2px underline in currentColor.
- **Mobile:** the links wrap on the same baseline; nothing collapses into a menu.

### Inputs / Fields
- **Style:** raised paper, 1px hairline border, 6px radius, at least 28px tall; each parameter has its label above and its URL name in monospace below the label. The Reset button shares the same shape.
- **Focus:** a 2px focus-colour ring, offset 2px.
- **Error:** the field's warning text in danger colour beneath the grid.

### Tables
- **Style:** 13px, header row in muted ink with a hairline beneath; a total row (tfoot or tr.total) is weight 600 with a hairline above. No zebra striping, no cell borders.
- **Narrow screens:** each table scrolls inside `.table-wrap`.

### Chart panel
- **Style:** the power-law plot sits on plot ground with a 1px hairline border and the 6px radius, reaching one spacing step past the column edges on desktop so the canvas keeps its width. Under 600px it is full-bleed, with no side border or radius.
- **Zoom:** drag a box, Ctrl/⌘ + scroll at the cursor, middle-drag to pan, double-click to reset; two fingers on touch. A bare scroll still scrolls the page.

### Under the chart
- **Live status** (14px soft ink, polite live region): the live price and when it was checked, then where each daily close came from. If the check fails it says so, and the committed data stays.
- **Hints** (12px muted): how to zoom (the mouse or touch wording, by `hover`), and, while candles are on, which size is drawn when "Fit the zoom" picks weekly or monthly ("Weekly candles at this zoom"). A size the reader picked needs no hint. A **Reset zoom** button appears only while zoomed.

### Chart key
- **Style:** a compact flowing key under the chart, three sentence-case groups (Price, Lines, Markers), each entry a small swatch of the real stroke or marker plus a 12px label. Price includes the live-price entry, and the candle entry while candles are on.

### Where Bitcoin stands
- **Style:** a section under the chart notes, above Model settings. An 18px headline ("Based on this fit, Bitcoin is currently worse than **X%** of days", or "better" at or above fair) with the share in bold tabular figures, a 13px detail line, then two plain tables: by halving era, and the cycle bottoms (or tops) on the current lines with their share to now and up to then. It recomputes with every settings change and live check. It replaced the Percentile page and its range charts on 2026-12-07; `/percentile/` redirects here.

### Stale notice
- **Style:** a caution-bordered box at the top of the page, 14px, shown only when the data is more than 3 days old.

## Do's and Don'ts

### Do:
- **Do** take every colour, size and space from the tokens in `src/styles/site.css`; pages keep only rules unique to them.
- **Do** keep the dark ground at #1a1a19 and the neutrals warm.
- **Do** place chart labels with `placeLabels`: confirmed extremes first, then provisional, then projected; drop a label rather than let it overlap a label or marker. (Labels may still cross a band line; that is accepted.)
- **Do** put the method next to the result in note type, and keep "fitted envelope, not a forecast" near projections.

### Don't:
- **Don't** add an interface accent colour, gradients, or shadows beyond the tooltip's (the hero scrim and the settings popover are the named exceptions).
- **Don't** shade or fill any area on the chart.
- **Don't** use cards or boxed panels for content; use hairlines and space. The power-law chart's plot panel is the one exception.
- **Don't** add uppercase eyebrow labels or kickers.
