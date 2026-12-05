# Bitcoin analytics site: planning prompt

**Status:** Prompt, ready for a plan-mode session · **Added:** 2026-12-05 · Sharpened with pstack (in-your-own-words → reframe → sharpen). Related: [bitcoin-onchain.md](bitcoin-onchain.md), [portfolio-backtester.md](portfolio-backtester.md)

---

Plan a personal Bitcoin research site: static, hosted from a private repo, possibly made public later as a portfolio piece. The first module is a power-law envelope model that I worked out in an earlier session (spec below). The site must grow into a collection of separate tools that share one data layer, so design module 1 as the first plug-in, not a one-off page.

This is a planning task. Don't write product code. You may write **throwaway spikes** in a scratch folder to settle any choice an experiment can settle; report what you observed and recommend an option based on it. Leave choices that no experiment can settle to me (listed at the end), and ask me about them before you finalize the plan.

## The standard the plan must meet

Treat the model as a hypothesis, not a fact. The plan must separate two questions and answer each with its own evidence:

1. **Reproduction:** does the rebuilt code match my prototype? Judged by a golden master (characterization test) built from the prototype's frozen data snapshot and reference values, within tolerances.
2. **Validity:** does the model hold up on data it wasn't fitted to? Judged by leave-one-cycle-out / walk-forward validation: refit without each cycle, and score how well the bands called that cycle's top and bottom (price error and date error).

Nothing in the plan may rely on look-ahead bias: any fit, extreme or signal shown for date D (and every backtester trade) may use only data available on D.

## Data (start from raw material)

- **Prices:** daily BTC/USD closes at a fixed cutoff (UTC midnight; record it in the schema) from 2010 to today, plus the current price. My prototype used the Coin Metrics community CSV on GitHub, which stopped updating in May 2026.
- **Experiment:** fetch full history from 2–3 maintained free candidates, diff them against each other day by day, and report coverage, gaps, outliers and disagreement. Check each one's terms and rate limits, including whether a committed price file in a repo that later goes public counts as redistribution. My earlier research in bitcoin-onchain.md and portfolio-backtester.md is a starting point (e.g. CoinGecko's free plan only covers 365 days; Coin Metrics is CC BY-NC). Recommend a primary source and a fallback from what you observed.
- **Halvings:** derive past halving dates from actual block timestamps (blocks 210,000 / 420,000 / 630,000 / 840,000) from a block-explorer API, not from memory. Estimate future halvings from block height and the observed average block time, and say how far off the estimate could be.
- **Storage:** versioned JSON in the repo, with a JSON Schema data contract validated in CI (sorted, no gaps, no outliers, schema version, source and fetch time per file). The daily update is a git-scraping workflow that commits only when data actually changes and is idempotent (re-running it gives the same files).
- **Vintages:** save each daily fit (parameters plus the extremes used) as a dated snapshot, so the site can show what the model said on any past date and the provisional low's history stays visible.

## Module 1: conservative power-law bands

Time variable: t = days since the genesis block (2009-01-03). Both axes log-scale.

**Cycle extremes** (daily closes unless noted):
- Tops: Dec 2013, Dec 2017, Apr 2021 and Nov 2021 (two separate points in the fit), Oct 2025.
- Bottoms: Jan 2015, Dec 2018, Nov 2022, plus the current cycle low (Dec 2026; intraday low $40,800, daily closes around $43,500 so far). This low is **provisional**: it updates with each new close until the cycle confirms it, and is marked as provisional on the chart.
- Excluded: the 2011 cycle (too early) and the Mar 2020 COVID crash (not a cycle bottom). Plot the 2011 points as visibly excluded.
- Detect extremes automatically within configurable date windows, with manual overrides.

**Lines:**
1. OLS power law (ln price on ln t) through the tops and through the bottoms. Fair price = their midpoint in log space (fair exponent = the average of the two).
2. Top line: ln(Top) = ln(Fair) + C_t · t^(−p_t). p_t from regressing ln(each top's log-distance above fair) on ln t. Then lower C_t until every top touches or exceeds the line (conservative). It approaches fair over time but never crosses it.
3. Bottom line: ln(Bottom) = ln(Fair) − C_b · t^(−p_b), p_b the same way. Anchoring of C_b is configurable: through the latest low, the least-squares fit, or a blend. The band only needs to sit roughly at the provisional low, within a stated tolerance.
4. Colour the price line orange above the top line, blue below the bottom line, gray between. Also mark the point where price first breaks above the top line in each cycle.

**Adjustable curves:** the viewer can change the curve parameters on the page (fair exponent and coefficient, top gap exponent and coefficient, bottom gap exponent and coefficient, and the bottom anchoring option) and see the lines, colouring, breach markers and projections redraw. A reset control returns to the defaults.
- **Defaults are my prototype's settings** (listed in docs/plan/prototype/README.md). The fit uses only the cycle extremes, so the script's fitted values match these settings until an extreme changes (for example when the provisional Dec 2026 low moves). The plan must say what the default shows after that happens (see the decisions list).
- Overrides affect the viewer's page only. They never change the committed data or the fitted parameters. Say whether the current settings should be shareable (e.g. in the URL).
- This means the band formulas run in the browser, even if the fit itself runs in the build script. Design the model code so the same functions serve both.
- Validate inputs and keep the invariants visible: if a setting makes a band cross fair price or a top fall below the top line, show that rather than silently clamping it.

**Experiments to run, then recommend:**
- **Anchoring default:** compare latest-low, least-squares and blend by their walk-forward error.
- **Halving offsets:** the prototype assumes top = halving + 500 days and bottom = halving + 830 days. Measure the actual offsets for every past cycle, and recommend whether to keep fixed offsets, use the measured averages, or show a date range.
- **Uncertainty:** bootstrap the extremes (resample which tops/bottoms are in the fit) to put ranges on each exponent and on the projected 2029 top and 2030 bottom. Tell me how wide they are; whether to show them on the chart is my call.
- **Cross-check:** compare the conservative top band with a 95th-percentile quantile-regression fit over all daily closes, and explain where they differ.

**Projections:** extend to 2050, dashed outside the fitted range.

**Reference values (golden master):** the reference prototype is docs/plan/prototype/v2-power-law-bands.html, saved 2026-12-05. Its exact parameters, extreme points and recomputed values are in docs/plan/prototype/README.md. Pin the tests to that date and those extreme points, not to "today". Its embedded price series is weekly samples with gaps, so test the fit from the listed extremes rather than re-detecting them from that series.
- Fair exponent 4.5013; top gap p 0.6564; bottom gap p 0.4720.
- On 2026-12-05: fair $107,774; bottom line passes through the $40,800 low.
- Projected top 2029-09-02 ≈ $302,661; projected bottom 2030-07-29 ≈ $101,887.

**Invariants to test as properties, not examples:** the top line never crosses fair; the bottom line never crosses fair; both bands converge on fair as t grows; every included top is on or above the top line; refitting the same data gives identical parameters.

## Chart behaviour (bugs from my prototype)

- The hover tooltip shows every series' value at the cursor's date, matched by actual date, never by array index. Each series appears once, with no duplicates when the cursor sits on a marker that lies on a line.
- Log x-axis ticks show calendar years.
- No shaded date-range boxes (on a log time axis they collapse into slivers late in the timeline).
- **Experiment:** build the same minimal chart (log-log axes, 4 series, markers, hover tooltip) in 2–3 charting libraries, then test each against the three rules above in a real browser with an automated check (e.g. Playwright). Recommend the library that passes with the least custom code and the smallest bundle.

## Site and stack

- Static site, no backend or database. Light and dark mode, readable on mobile. Keep dependencies light.
- Each tool is a self-contained module (its own page, data and model code) that plugs into a shared layout, chart theme and data layer. Define the module contract (what a module provides, what it may import) and show module 1 fitting it.
- **Framework:** recommend one, with brief trade-offs (e.g. Astro islands vs plain multi-page Vite). Spike it only if the choice is close.
- **Hosting:** GitHub Pages vs Vercel for a free, private-repo setup. Check current plan terms in the official docs, and prove the winner with a test deploy from a private repo, including the scheduled data update triggering a redeploy.
- **Independent check of the fit:** reproduce the fair exponent and the two gap exponents in a spreadsheet (LINEST) from the same extremes, as an oracle that shares no code with the site.

## Future modules (the structure must make these drop in)

- CAGR calculator from any start date to the fair, top or bottom path.
- Leveraged-ETF volatility-drag simulator (drag ≈ ½(L² − L)σ², using realized volatility).
- Cycle strategy backtester (short from tops to bottoms, long from bottoms to tops, vs buy-and-hold), with no look-ahead bias, plus fees and slippage.
- On-chain charts from [bitcoin-onchain.md](bitcoin-onchain.md), and possibly the [portfolio-backtester.md](portfolio-backtester.md) idea.

## Deliverables

- Recommended stack with the evidence from each spike.
- Repository structure and the module contract.
- Data pipeline: fetch → validate → fit → save vintage → commit → deploy, including what happens when the primary source fails.
- Testing: golden master, property tests, walk-forward validation report, data-contract checks, browser checks for the chart, and the spreadsheet oracle.
- Hosting recommendation and deployment workflow.
- Phased milestones, with module 1 shipping first and each phase ending in a state that can be checked.

## Decisions that are mine (ask me; experiments can't settle these)

- Whether the site stays private or goes public, and when.
- Whether to show uncertainty ranges on the chart, or keep clean lines.
- What the adjustable curves default to once the fit moves away from my prototype's settings: the frozen prototype settings, the latest fit, or the latest fit with a one-click "prototype (5 Dec 2026)" preset.
- Which future modules come next, and whether this site absorbs the on-chain and backtester ideas.
- Visual style (colours beyond the orange/blue/gray rule, layout feel).
- Any spending (paid data, a custom domain).
- A "not financial advice" notice and how prominent it is, if public.
