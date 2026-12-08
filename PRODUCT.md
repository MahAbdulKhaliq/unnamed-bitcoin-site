# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner first: a self-directed Bitcoin researcher who checks where price sits against a fitted power-law envelope and how unusual today's price is in the history. They use it on desktop for study and on a phone for a quick look. Visitors second: it is a simple portfolio project, shared by direct link, so a first-time visitor (a reviewer or peer) must be able to follow it without a walkthrough, but the daily use is the owner's (confirmed 2026-12-07).

## Product Purpose

A personal research site, static and rebuilt daily, that turns raw daily BTC/USD closes into a few honest, testable views. The power-law page draws conservative bands (fair, top, bottom) fitted to cycle extremes, with adjustable parameters, presets (Latest fit, Prototype, Traditional), projections and out-of-sample validation. Its "Where Bitcoin stands" readout places today's price between the bottom and top lines and ranks it against every past day, by halving era and against past cycle bottoms or tops, recomputed live from the settings and the live price. The separate Percentile page was retired on 2026-12-07; `/percentile/` redirects to the readout. More modules (CAGR calculator, cycle backtester, on-chain charts) may plug into the same data layer later. Success: the numbers are right, the method is visible, and nothing overclaims.

## Positioning

Treats the model as a hypothesis, not a fact: every fit, extreme and projection is reproducible from committed data, tested against a golden master and a spreadsheet oracle, scored out of sample (walk-forward, leave-one-cycle-out), and never uses data after the date it describes. Generic BTC dashboards show the curve; this site shows the curve and how well it has held up.

## Operating Context

- Data updates by a scheduled GitHub Action (01:17 and 07:17 UTC); a staleness notice appears when the data is more than 3 days old.
- Hosted on Vercel Hobby from a private repo; deploys on every push to main.
- Public but unlisted (noindex, robots disallow), shared by direct link; the owner confirmed on 2026-12-07 that it stays unlisted for now. Since 2026-12-08 robots.txt lets LinkedInBot in and every page carries og: tags (`public/og.png`), so a link shared on LinkedIn shows a preview; search engines stay out.
- Readers hover the chart, change parameters and presets (kept in the URL), read the "Where Bitcoin stands" readout and the validation tables.

## Capabilities and Constraints

- Static Astro site, no backend. Light and dark follow the system setting. Must read well at 375 px.
- Chart rules: the tooltip matches every series by date; x ticks are calendar years on 1 January; no shaded areas; the price line is coloured by zone (orange above top, blue below bottom, grey between).
- Viewer overrides live only in the URL and page memory; they never change data.
- Licensed data: Coin Metrics community data (CC BY-NC 4.0, credited on every page). ChartInspect data is local-only and never deployed. No Coinbase or Yahoo data is committed.
- Presets are named without their sources on the page (owner, 2026-12-07); sources stay in the repo (`src/modules/power-law/config/`).
- Terminology: fair price, top line, bottom line, cycle top/bottom, provisional low, breach, projected top/bottom, halving era, place in the band.

## Brand Commitments

- Name: "Unnamed Bitcoin Site" (owner, 2026-12-07), replacing "Bitcoin research". The name is a deliberate, self-aware joke for a simple portfolio project that is nothing serious; it is the only joke. Headings, explanations and figures stay plain-spoken and exact (owner, 2026-12-07).
- The styling should still be good: the owner asked for a redesign pass of the entire site (2026-12-07), which supersedes the 2026-12-06 "refine this look, don't replace it" commitment.
- Footer disclaimer on every page ("Not financial advice") and "fitted envelope, not a forecast" wording near projections.
- Figures that depend on the settings say so ("Based on this fit, …").

## Evidence on Hand

- Committed data: `data/prices/btc-usd.json`, `data/chain/halvings.json`, `data/modules/power-law/` (vintages, validation.json).
- The reference prototype: `docs/plan/prototype/`.
- No testimonials, users or press. Do not invent any.

## Product Principles

1. Honest over impressive: show the method, the uncertainty and the misses.
2. No look-ahead: what the site shows for a date uses only data up to that date.
3. The chart is the product; everything else explains it.
4. Every number traces to committed data and a test.
5. The name can joke; the numbers never do.

## Accessibility & Inclusion

WCAG 2.1 AA (axe in CI) in light, dark and the stale state; no horizontal overflow at 375 px outside scrolling tables; keyboard-operable controls.
