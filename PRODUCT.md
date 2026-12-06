# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner, a self-directed Bitcoin researcher who checks where price sits against a fitted power-law envelope and how unusual today's price is in the history. They use it on desktop for study and on a phone for a quick look. Later the site may go public as a portfolio piece, so a first-time visitor (a reviewer or peer) must be able to follow it without a walkthrough.

## Product Purpose

A personal research site, static and rebuilt daily, that turns raw daily BTC/USD closes into a few honest, testable views. Module 1 draws conservative power-law bands (fair, top, bottom) fitted to cycle extremes, with adjustable parameters, projections and out-of-sample validation. Module 2 places the latest close among every daily close, by halving era and against power-law fair. More modules (CAGR calculator, cycle backtester, on-chain charts) plug into the same data layer later. Success: the numbers are right, the method is visible, and nothing overclaims.

## Positioning

Treats the model as a hypothesis, not a fact: every fit, extreme and projection is reproducible from committed data, tested against a golden master and a spreadsheet oracle, scored out of sample (walk-forward, leave-one-cycle-out), and never uses data after the date it describes. Generic BTC dashboards show the curve; this site shows the curve and how well it has held up.

## Operating Context

- Data updates by a scheduled GitHub Action (01:17 and 07:17 UTC); a staleness notice appears when the data is more than 3 days old.
- Hosted on Vercel Hobby from a private repo; public but unlisted (noindex, robots disallow) until the owner decides otherwise.
- Readers hover the chart, change parameters (kept in the URL), and read tables of validation and percentiles.

## Capabilities and Constraints

- Static Astro site, no backend. Light and dark follow the system setting. Must read well at 375 px.
- Chart rules: the tooltip matches every series by date; x ticks are calendar years on 1 January; no shaded areas; the price line is coloured by zone (orange above top, blue below bottom, grey between).
- Viewer overrides live only in the URL and page memory; they never change data.
- Licensed data: Coin Metrics community data (CC BY-NC 4.0, credited on every page). ChartInspect data is local-only and never deployed. No Coinbase or Yahoo data is committed.
- Terminology: fair price, top line, bottom line, cycle top/bottom, provisional low, breach, projected top/bottom, halving era.

## Brand Commitments

- Name: "Bitcoin research". Quiet, chart-first, plain-spoken. Confirmed by the owner (2026-12-06): refine this look, don't replace it.
- Footer disclaimer on every page ("Not financial advice") and "fitted envelope, not a forecast" wording near projections.

## Evidence on Hand

- Committed data: `data/prices/btc-usd.json`, `data/chain/halvings.json`, `data/modules/power-law/` (vintages, validation.json, bootstrap.json).
- The reference prototype: `docs/plan/prototype/`.
- No testimonials, users or press. Do not invent any.

## Product Principles

1. Honest over impressive: show the method, the uncertainty and the misses.
2. No look-ahead: what the site shows for a date uses only data up to that date.
3. The chart is the product; everything else explains it.
4. Every number traces to committed data and a test.

## Accessibility & Inclusion

WCAG 2.1 AA (axe in CI) in light, dark and the stale state; no horizontal overflow at 375 px outside scrolling tables; keyboard-operable controls.
