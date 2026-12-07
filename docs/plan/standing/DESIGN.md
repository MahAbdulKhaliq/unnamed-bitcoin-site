# Plan: "Where Bitcoin stands" on the power-law page; retire the Percentile page

## Context

The Percentile page ranks the latest close by raw price and by ratio to fair, at build time, on a page of its own. You asked for the percentile to live on the power-law page instead, calculated live, and measured against the chart's own lines.

Your answers (2026-12-07) set the following:

- **The measure** is the price's place between the bottom line (0%) and the top line (100%), on the log scale, ranked against every past day.
- **Below fair**, the readout says "Bitcoin is currently worse than X% of days". X is the share of days that sat higher in the band.
- **Above fair**, it says "Bitcoin is currently better than X% of days". X is the share of days that sat lower.
- **Cycle extremes** on the side of fair that today is on are ranked the same way: bottoms when below fair, tops when above. Each gets two figures:
  - against every day up to now;
  - against only the days before it, as things stood then.
- **Halving eras:** an overall figure plus one row per halving era.
- **Raw-close percentiles** are dropped.
- **The Percentile page goes.**

"Dynamic" means the readout follows the model settings (params, anchor, preset) and the live price, recomputed in the browser.

## Approach

### S1 Model (pure, unit-tested)
**New `src/modules/power-law/model/standing.ts`:**

- `bandPosition(price, t, line)` = (ln p − ln bottom(t)) / (ln top(t) − ln bottom(t)), using `bands(params)` from `model/bands.ts`. The fair line need not be the midpoint, so the side comes from `price >= fair(t)`.
- `standing({ days, halvings, extremes, params, now })`:
  - `days` are the daily closes `[t, close][]`, committed plus any fetched live.
  - `now` is `{ t, price, source: 'live' | 'close' }`.
  - It returns:
    - `now`: position, side, `share` and `n`. The share counts strictly worse days (higher position) when below fair, or strictly better days (lower) when above. The day being ranked is never in its own comparison set, so a close compares against the other days and a live price against every close.
    - `eras`: one row per halving era, plus "All days". Each row has its label, from/to, n and the share for today with the same wording direction. This moves the era split from `percentile/model/percentile.ts` `byEra`; the `Position` counting moves with it.
    - `extremes`: the confirmed and provisional extremes of the matching kind, never excluded ones. Each has its date, close and position, plus two shares:
      - `toNow`, against every other day to the latest;
      - `toThen`, against the days before its date.
- **Unit tests in `tests/standing.test.ts`:**
  - position 0 on the bottom line, 1 on the top, 0.5 at the log midpoint;
  - the share direction flips at fair;
  - ties are counted as neither;
  - `toThen` ignores later days;
  - era split at halving days;
  - real-data pins (for example the 2022 bottom against the latest fit), computed independently in the test.

### S2 The readout on the power-law page
- **Placement:** a `<section id="standing" aria-labelledby>` directly under the chart notes, above Model settings, headed "Where Bitcoin stands". It holds:
  - **Headline** (`data-standing-headline`): "Based on this fit, Bitcoin is currently worse than **X%** of days." (owner wording 2026-12-07: the share depends on the lines in the settings) or "…better than **X%** of days."
  - **"Since" line** (`data-standing-since`, owner request 2026-12-07, because the all-days share is dominated by 2010–2016; reworded the same day because the date alone pointed at a shallow dip): "Apart from Dec 4, Dec 5 and Dec 6, 2026, today's 7.7% is the lowest place in the band since Mar 24, 2017, when it sat at 6.5%. That earlier low spell went down to -9.8%, on Aug 24, 2015." ("highest", "high spell", "up to" above fair; the two places in the first sentence get one decimal, or as many more, up to four, as it takes for them to read differently). The since date opens the earliest stretch, a year or more with no day further out than today, after which at most 10 days were further out: the strongest claim the days allow. Those days are named ("Apart from N later days" past three). *(QA 2026-12-07: this was "the longest stretch", which hid a true line when the longest stretch was followed by too many days.)* The spell runs back from the since date over days further out than today until a year passes without one; its deepest day is named unless it is the since day. It is the deepest place in the band, not the cycle bottom by price (the fit's 2015 bottom, Jan 14, 2015, sat at 3.6%). With no day further out at all: "No day since Jul 18, 2010 sat lower in the band."; when the stretch opens with the data and only a few recent days were further out: "Apart from Dec 4, Dec 5 and Dec 6, 2026, no day since Jul 18, 2010 sat lower in the band." (the Traditional preset on Dec 7). No line when no stretch of a year or more is followed by 10 days or fewer. On a tie in depth the since day is the deepest; only a strictly deeper day in the spell is named.
  - **Detail line:** "At $P (live price, 06:39 UTC | the Dec 6 close), it sits Y% of the way from the bottom line to the top line, below fair. N of M days since Jul 18, 2010 sat higher."
  - **"By halving era" table:** era, days, and "Today is worse/better than" as a share.
  - **"Cycle bottoms on these lines" table** ("Cycle tops…" when above fair): date, close, place in band, "Worse than, of days to now", "Worse than, of days up to then". The provisional row is marked provisional.
  - **A note:** the lines before Dec 2013 extend the fit backwards; the figures follow the settings above and the live price; they describe past prices and are not a forecast.
- **`src/modules/power-law/ui/standing.ts`:** `renderStanding(el, result)`. It builds the DOM with `textContent` only, and formats with `formatPrice`/`formatDate` from `src/lib/chart/format.ts`.
- **Wiring in `Page.astro`:** a `refreshStanding()` uses the current view (from `onChange`) plus the live closes and rate (from `startLive.onUpdate`), so it runs on every settings change and every live check. `now` is the live rate when newer than the last close, else the last close.
- **Styles:** reuse the validation page's `.table-wrap` and table styles and `.note`. Tables scroll inside `.table-wrap` at 375 px, with no page overflow.

### S3 Retire the Percentile page
- **Delete:**
  - `src/modules/percentile/**`, including `rangeChart`;
  - `src/pages/percentile/index.astro`;
  - `tests/e2e/percentile.spec.ts`;
  - `.claude/skills/verify/features/percentile.md`.
- **Edit:**
  - drop `percentile` from `src/modules/registry.ts`;
  - drop the percentile figure from `src/pages/index.astro`.
- **Redirect:** add `redirects: { '/percentile/': '/power-law/#standing' }` in `astro.config.mjs`. Static output writes a meta-refresh page, so old links still land.
- **Home page:** the power-law figure gains the headline sentence, computed at build with `standing()` on the latest fit and last close.
- **Tests:** update the page lists in `layout.spec`, `a11y.spec` and `staleness.spec`, and `home.spec`'s percentile check. The redirect gets one check.
- **Cleanup:** remove `lib/stats/quantile.ts` only if nothing else imports it (depcruise and knip-style grep).

### S4 Docs, evidence, QA
- **Plan files:** `docs/plan/standing/{DESIGN,CHECKLIST,QA}.md`, per the global flow.
- **Notes elsewhere:**
  - a short "owner change" note in `docs/plan/DESIGN.md` and `ARCHITECTURE.md`, where module 2 is described;
  - the root `DESIGN.md` page list;
  - the verify feature map (`power-law-chart.md` gains the standing section, `README.md` index).
- **Screenshots** at 1280 and 375 px, light and dark:
  - the default view;
  - a settings change that flips today above fair (for example a lower `nFair`);
  - with a live price.
- **Independent QA:** the qa-reviewer runs against `docs/plan/standing/QA.md`, in the background. Then fix, re-check (sonnet, narrow) and commit each phase after `npm run gate`.

### S6 Exact power-law lines (owner request 2026-12-07)
Bitbo's chart (owner screenshot, 2026-12-07) has three straight power laws, measured from its pixels to within 2% (log10 residual at most 0.008):
- fit: 10^-17.025 x t^5.848 (published 10^-17.016 x t^5.845; the preset keeps the published values);
- support: 10^-17.480 x t^5.849, a constant 0.35x fair;
- resistance: 10^-13.378 x t^5.032, a flatter line: about 25x fair in Jul 2010, 2.2x in 2040. The closes at the tops, against it: 2011 1.02x, Dec 2013 1.14x (both poke just above, as on Bitbo's chart), 2017 0.97x, Apr 2021 0.64x, Nov 2021 0.54x, 2025 0.26x (the 2025 top sits near fair on these lines). Measured on the owner's screenshot, the line is about $993 on 2013-12-04 and about $400k in 2025, which this matches.

Our top line (fair x e^(topC t^-topP)) can come within 32% of that resistance at best, so each gap gains a log-slope term:
- **ln Top = ln Fair + topC*t^-topP + topS*ln t; ln Bottom = ln Fair - botC*t^-botP + botS*ln t.**
- With topP = 0 the top line is exactly 10^a x t^n, a = log10 AFair + topC/ln 10, n = nFair + topS. Traditional: topP 0, topC = ln 10 x 3.647, topS = -0.816 (Bitbo's resistance relative to its measured fit line); botP 0, botC = ln(1/0.35), botS 0.
- `topS` and `botS` are optional in `Params` and read as 0 when absent, so the fit, the bootstrap, the vintages and the committed data keep their six numbers. The view's params always carry all eight (`ViewParams`).
- Form: two more inputs, "Top gap slope" and "Bottom gap slope". URL: `topS` and `botS` join the param keys; a link without them reads 0, so every old link keeps its view.
- Invariants: with a slope the gap's sign is not fixed for all t, so the crossing checks sample t up to 2100 and name the year a line meets fair. Traditional's warnings stay hidden (S5.4).
- Standing: a day whose top line is not above its bottom line has no place in the band (`bandPosition` NaN), and with a slope the page gives no ranking unless the top line is above fair and the bottom line below it on every day and today, as its "No ranking" message says. *(QA 2026-12-07: a top slope of -0.1 had put the top line under fair on 3,969 days while the page still ranked.)*
- Shares read with one decimal, but never "100.0%" unless every day counts: 5,983 of 5,985 reads 99.9%.

## Critical files
- **New:** `src/modules/power-law/model/standing.ts`, `src/modules/power-law/ui/standing.ts`, `src/modules/power-law/tests/standing.test.ts`, `tests/e2e/standing.spec.ts`
- **Changed:** `src/modules/power-law/Page.astro`, `src/pages/index.astro`, `src/modules/registry.ts`, `astro.config.mjs`, and the e2e page lists
- **Removed:** `src/modules/percentile/`, `src/pages/percentile/`
- **Reused:**
  - `bands()` from `model/bands.ts`;
  - the `byEra` logic from `percentile/model/percentile.ts` (moved);
  - `formatPrice`/`formatDate`;
  - the live state from `ui/live.ts`;
  - the e2e Coin Metrics route fixture in `tests/e2e/test.ts`.

## Kept
- **Chart and page contract:** the chart rules and the page contract (ids, data-* hooks, dataset labels).
- **Accessibility:** axe clean, and no overflow at 375 px.
- **Validation page:** unchanged.
- **Data:** no new data files.
- **Restrictions:** never commit .claude/ or .env*.

## Verification
1. `npm run gate` per phase. It covers tsc, lint, depcruise, vitest, astro check and Playwright.
2. **`standing.spec`:**
   - the default view's headline, detail and tables match `standing()` computed in the test from the committed data;
   - typing a param changes the figures;
   - a routed live rate becomes "now" and the detail says "live price";
   - a view above fair says "better than" and lists cycle tops;
   - `/percentile/` lands on `/power-law/#standing`.
3. **By hand** in the verify preview with the real APIs: the figures move when the live price updates and when settings change.
4. **Independent QA:** `Run QA: follow docs/plan/standing/QA.md against docs/plan/standing/DESIGN.md and report every gap.`
