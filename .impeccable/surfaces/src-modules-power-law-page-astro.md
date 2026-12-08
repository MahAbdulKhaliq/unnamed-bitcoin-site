---
version: 1
slug: "src-modules-power-law-page-astro"
primary_target: "src/modules/power-law/Page.astro"
related_targets: ["src/pages/index.astro","src/modules/power-law/ValidationPage.astro","src/layouts/Base.astro"]
---

## Scope

The power-law page (`/power-law/`), the surface that sets the world for the whole site (home, validation, About). Mode: Operate (study and adjust), with Read passages.

## Audience, job, constraints

The owner first, studying where price sits against the fitted lines and how unusual today is; visitors second, following it without a walkthrough. Everything the page has today stays: chart with zones, markers, projections, live price, candles, zoom; legend; notes; "Where Bitcoin stands" with its since line and two tables; model settings; validation link. Controls keep working exactly as now (owner: unfamiliar controls would feel wrong). Not playful, not sparse. Dark first (owner, 2026-12-07); since 2026-12-08 the reader picks System, Light or Dark in the settings gear, System by default, and the home page carries the "Deep field" hero, which since overdrive 2 (2026-12-08) is itself the chart, with dotted projections to 2030 and a scrim behind the text; About has a calmer field, count-up figures and a scroll-drawn timeline (DESIGN.md, Settings, themes and motion). Chart finish at the level of a professional charting site.

## Direction contract

THESIS: A dark research almanac: the page is a numbered set of sections, each a graphite panel, with a running section index that carries each section's key figure. It refuses both the single long column of prose and the crypto trading terminal.

OWN-WORLD: Graphite ground #0f1216, panels #141920 split by 1px seams #252d36, ink #dfe4ea, muted #8693a1; line inks orange top, green fair, blue bottom; amber #f2b134 reserved for today only (live price, today's line and axis tag, the readout figure). IBM Plex Sans (self-hosted variable, owner 2026-12-08, replacing the system sans for readability), tabular figures everywhere, section numbers §1 to §6 in amber-free muted caps beside panel titles. No cards with shadows, no gradients except the band gauge.

STORY: The visitor sees the chart and where Bitcoin stands together, understands today's place between the lines in one glance (gauge plus sentence), adjusts the settings directly under the chart and watches both update, then reads the notes, eras, cycle bottoms and validation link below.

FIRST VIEWPORT: Top bar: site name, pages, live price in amber with its time. Left: sticky section index (§1 Bands, §2 Where Bitcoin stands, §3 Model settings, §4 Notes, §5 By halving era, §6 Cycle bottoms, Validation), each with its live key figure. Main: §1 chart panel (two-thirds) with the right price axis, coloured price tags for top, fair, bottom and today, crosshair with date and price labels on the axes, full legend under it; §2 readout panel (one-third) beside it with the headline, band gauge, since line and detail. §3 Model settings panel directly under the chart: a row of Preset, Bottom anchor, Uncertainty, Candles, Candle size, Reset; then three compartments, Fair (exponent, coefficient), Top line (gap exponent, coefficient, slope), Bottom line (gap exponent, coefficient, slope). Phones: index becomes a horizontal strip, panels stack chart, readout, settings.

FORM: Ephemeris, an astronomical almanac's numbered sections and running heads; position 4 on my ordered list in round three, kept by the owner with changes (settings under the chart, compartments per line, About page). Raises: one visible 12-column grid (Crouwel), excluded extremes greyed not removed (character catalog), amber for today only (orienteering), live price updates in place (split-flap). seed:8acb89fe1b85023a

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- About page copy beyond the portfolio link (owner to supply or approve).
