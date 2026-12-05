# Step 1 research: findings and evidence

**Date:** 2026-12-05 · **Scope:** the experiments listed in [PROMPT.md](PROMPT.md), run as throwaway spikes. No product code. Spike scripts and raw outputs are in the session scratchpad (`C:\Users\Mahmood\AppData\Local\Temp\claude\s\276117965193\scratchpad\`); that folder can be cleared, so every number the plan depends on is copied here.

## Summary

| Question | Recommendation | Confidence |
|---|---|---|
| Primary price source | **Coin Metrics Community API** (`PriceUSD`), not the frozen GitHub CSV | High |
| Fallback / cross-check | **Bitstamp** public OHLC (also the source for intraday lows) | Medium (terms unclear for redistribution) |
| Avoid | Coinbase and Yahoo (terms bar redistribution), CoinGecko free (365 days only), CryptoCompare/CoinDesk (needs a key now) | High |
| Halving dates | From block timestamps: 2012-11-28, 2016-07-09, 2020-05-11, 2024-04-20. Next (block 1,050,000) ≈ **2028-04-12 ± ~2 weeks** | High |
| Halving offsets | **Show a date range**, not a fixed offset. Top ≈ H+535 d (2017–2025 cycles, sd 11 d); bottom H+777…959 d | Medium |
| Bottom anchoring default | **Latest low** (wins walk-forward, matches the prototype). The choice moves errors by 3–4 points; the model's own out-of-sample error is 23–56% | Low-medium: only 2 walk-forward folds |
| Uncertainty | Very wide: 2029 top p5–p95 ≈ $210k–$650k; 2030 bottom ≈ $80k–$170k; dominated by the two most recent extremes | High (that it is wide) |
| QR cross-check | The two top curves agree only around 2015–2017; afterwards the conservative top sits 30–67% below q95 and the gap widens to 2050 | High |
| Charting library | **Chart.js 4** (tree-shaken, ~51 KB gz) with a shared date-matched tooltip; uPlot (~24 KB) as runner-up | Medium-high |
| Hosting | **GitHub Pages needs GitHub Pro for a private repo.** Vercel Hobby works on Free but bot commits may not trigger deploys. See §7 | Medium |

Two findings change the brief's assumptions:

1. **Coin Metrics is not dead.** Only the GitHub CSV stopped (last row 2026-05-23). The community API returned daily `PriceUSD` through 2026-12-04 today, identical to the CSV on every overlapping day.
2. **The model does not validate well out of sample** (§4). This doesn't block building it, but the site should present it as a hypothesis, and the walk-forward report is a real deliverable, not a formality.

---

## 1. Price data sources

**Method:** fetched full daily history from six endpoints with no key ([`fetch.mjs`](#evidence-files)), normalised to `{date: close}`, compared day by day ([`compare.mjs`](#evidence-files)). All six label a daily candle by its UTC open date, and the close is the price at the next 00:00 UTC. Shifting any source by ±1 day raises its median disagreement with Coin Metrics from ~0.1% to ~1.5%, so the date keys are aligned as-is.

### Coverage and data quality

| Source | Days | First | Last | Gaps | Isolated spikes (>20% and reverts) | Notes |
|---|---|---|---|---|---|---|
| Coin Metrics API `PriceUSD` | 5,984 | 2010-07-18 | 2026-12-04 | 0 | 5 (2011–2013, real thin-market moves) | Publishes yesterday's close, not today's |
| Coin Metrics GitHub CSV | 5,789 | 2010-07-18 | **2026-05-23** | 0 | same 5 | Identical to the API: 2 of 5,789 days differ, max 0.0008% |
| Bitstamp `/api/v2/ohlc` | 5,589 | 2011-08-18 | 2026-12-05* | 0 | 6 | 33 zero-volume days 2011–2015 (incl. the Jan 2015 hack halt) carry a stale close |
| Bitfinex candles | 4,991 | 2013-03-31 | 2026-12-05* | **1 (2016-08-03…09)** | 4 | Trades at a premium in 2017 (e.g. +8% vs others 2017-04-17…26) |
| Coinbase Exchange candles | 4,157 | 2015-07-20 | 2026-12-05* | 0 | 0 | **Bad candle 2026-11-13: close 64,113 vs 68,1xx–68,3xx everywhere else** |
| Yahoo `BTC-USD` | 4,463 | 2014-09-17 | 2026-12-05* | 0 | 0 | Unofficial endpoint |

\* The 2026-12-05 row on exchanges is today's unfinished candle. The pipeline must drop the current UTC day.

### Disagreement (|% diff| on common dates, 2018–2026)

| Pair | Median | p95 | p99 | Max |
|---|---|---|---|---|
| Coin Metrics vs Bitstamp | 0.09% | 0.51% | 1.05% | 3.2% (2021-05-12) |
| Coin Metrics vs Coinbase | 0.09% | 0.50% | 1.06% | 6.2% (2026-11-13, Coinbase error) |
| Coin Metrics vs Yahoo | 0.11% | 1.23% | 1.80% | 3.7% |
| Coin Metrics vs Bitfinex | 0.15% | 1.78% | 3.41% | 6.2% |
| Bitstamp vs Coinbase | 0.02% | 0.11% | 0.28% | 6.4% (same Coinbase error) |

Before 2014, disagreement is large (Coin Metrics vs Bitstamp 2011–2013: p95 9.8%, max 43% on 2011-10-19). Only Coin Metrics covers 2010-07 to 2011-08 at all. Coin Metrics differs from the mean of Bitstamp and Coinbase by more than 2% on only 7 days since 2018.

### The prototype was built on Coin Metrics

Every extreme in the prototype matches Coin Metrics `PriceUSD` to the cent after rounding (2013-12-04: 1,134.93 → $1,135; 2017-12-16: 19,640.51 → $19,641; 2022-11-09: 15,758.29 → $15,758; and so on). On the same dates, other sources differ by up to 3% (2017-12-16: Bitstamp 19,188, Bitfinex 19,210). Switching sources would shift the golden-master inputs, so the primary source should stay Coin Metrics.

### Terms (official pages, read 2026-12-05)

| Source | Rate limit | Licence / redistribution | Committing a price file to a repo that later goes public |
|---|---|---|---|
| Coin Metrics Community (now owned by Talos; docs at kb.talostrading.com) | 10 requests / 6 s per IP | CC BY-NC 4.0 | **Allowed if non-commercial and credited.** Cleanest option. Formal Terms of Use URL now redirects to Talos marketing, so unread |
| Bitstamp | 400 req/s; 10,000 per 10 min | Only says commercial redistribution needs an agreement (partners@bitstamp.net) | **Unclear** for non-commercial use |
| Coinbase Exchange | 10 req/s | Market Data Terms: personal or research use; no redistributing or displaying data or derived charts (from search excerpts; page returned 403) | **No** |
| Bitfinex | 10–90 req/min | Terms page didn't render | Unknown |
| Yahoo chart endpoint | Unpublished | Bans automated collection and redistribution without written permission | **No** |
| CoinGecko Demo | 10k credits/month | 1 year of daily history; attribution required | History too short |
| CryptoCompare / CoinDesk Data | — | `histoday` now returns 401 "API key required" | Not tested further |
| mempool.space (block data) | Unpublished; 429 when exceeded | Terms page didn't render | Low risk: public chain data, fetched once per halving |

### Recommendation

- **Primary:** Coin Metrics Community API `PriceUSD`, credited as CC BY-NC 4.0 on the site and in the README. It keeps the golden master exact, has the longest history, and is the only licence that clearly allows a public repo.
- **Fallback:** Bitstamp OHLC. When Coin Metrics fails, take the missing days from Bitstamp, mark each row with its source, and backfill from Coin Metrics when it recovers. Bitstamp matches Coin Metrics to a 0.09% median since 2018. Its pre-2015 zero-volume days need a validation rule (stale close).
- **Cross-check in CI:** compare the newest days against Bitstamp and fail (or flag) above ~3% disagreement. That threshold would have caught Coinbase's 2026-11-13 error.
- **Intraday lows:** Coin Metrics has closes only. The 2026-12-05 low the spec uses ($40,800) is intraday. Bitstamp shows $40,782.16 and Coinbase $40,810.66 for that day, against a close around $43,5xx. A close-only pipeline would detect about $43,500, not $40,800. The plan needs either a low field from Bitstamp or the manual override the spec already allows.
- **Redistribution caveat:** if the repo goes public, store only Coin Metrics-derived values (plus Bitstamp-filled days, whose status is unclear). Never commit Coinbase or Yahoo data.

---

## 2. Halvings

**Block timestamps** (mempool.space and blockstream.info agree on hash and timestamp for all four):

| Block | Hash (prefix) | Timestamp (UTC) |
|---|---|---|
| 210,000 | 000000000000048b95… | 2012-11-28 15:24:38 |
| 420,000 | 000000000000000002cc… | 2016-07-09 16:46:13 |
| 630,000 | 000000000000000000024b… | 2020-05-11 19:23:43 |
| 840,000 | 0000000000000000000320… | 2024-04-20 00:09:27 |

Genesis block timestamp: 2009-01-03 18:15:05 UTC (t = 0 at 2009-01-03 00:00 UTC, as in the spec). Chain tip at the time of measurement: block 978,933 at 2026-12-05 21:51:23.

### Average block time

| Range | Avg minutes |
|---|---|
| 0–210k | 9.770 |
| 210k–420k | 9.044 |
| 420k–630k | 9.614 |
| 630k–840k | 9.868 |
| 840k–tip | 9.949 |
| Last ~6 months / 1 year / 2 years | 9.965 / 10.038 / 9.964 |

### Next halvings

| Block | Blocks away | At 10.000 min | At 9.949 (since 840k) | At 10.038 (last year) |
|---|---|---|---|---|
| 1,050,000 | 71,067 | 2028-04-12 | 2028-04-09 | 2028-04-14 |
| 1,260,000 | 281,067 | 2032-04-09 | 2032-03-30 | 2032-04-17 |
| 1,470,000 | 491,067 | 2036-04-07 | 2036-03-20 | 2036-04-20 |

**How far off:** for the 2028 halving the three rate assumptions span 5 days. Backtesting the estimator (predict each halving at the previous one, four years out): errors of −106 to +83 days with the previous epoch's rate, and −139 to −19 days with 10 minutes. Block times have been much steadier since 2020 (each epoch's average within 1.5% of 10 min). At that level a 1.35-year horizon gives about ±7 days, so **±2 weeks** is a fair stated range for 2028, growing roughly in proportion to distance (about ±1–2 months for 2032).

The prototype assumed H5 = 2028-04-20 (2029-09-02 − 500 = 2028-04-20) and exact 4-year steps. That is about 8 days later than the central estimate.

### Halving offsets

Measured from each halving's UTC day to the extreme's day (daily closes):

| Cycle | Halving | Top(s) | Top offset | Bottom | Bottom offset | Top → bottom |
|---|---|---|---|---|---|---|
| 1 | 2012-11-28 | 2013-12-04 | +371 | 2015-01-14 | +777 | 406 |
| 2 | 2016-07-09 | 2017-12-16 | +525 | 2018-12-15 | +889 | 364 |
| 3 | 2020-05-11 | 2021-04-13 / 2021-11-08 | +337 / +546 | 2022-11-09 | +912 | 366 |
| 4 | 2024-04-20 | 2025-10-06 | +534 | 2026-12-05 (provisional) | +959 | 425 |

- **Tops (last top of each cycle):** mean +494 d (sd 82). Without 2013: **+535 d (sd 11)**. The prototype's +500 was off by −129, +25, +46, +34 days.
- **Bottoms:** mean +884 d (sd 77), or +859 d over the three confirmed bottoms. The prototype's +830 was off by −53, +59, +82, +129 days. The bottom offset has grown every cycle (777 → 889 → 912 → 959), so a fixed offset is drifting.
- **Walk-forward** (predict each cycle's offset as the mean of earlier cycles): top errors +154, +98, +53 days; bottom errors +112, +79, +100 days. Every forecast was early.

**Recommendation:** show a **date range** rather than a single date. A reasonable default is the min–max of measured offsets across confirmed cycles (tops H+371…546, or H+525…546 if you treat 2013 as a different regime; bottoms H+777…912, widening to 959 if the current low holds). Use the mean for the marker's centre. Keep fixed offsets only as the "prototype" preset. The range itself is your call to show or not, but a single date implies precision the data doesn't have.

---

## 3. Reproducing the prototype fit

Implemented the spec's fit from scratch ([`model.mjs`](#evidence-files)) and ran it on the prototype's extremes.

| Parameter | Prototype | Refit with README's rounded prices | Refit with Coin Metrics unrounded closes |
|---|---|---|---|
| nFair | 4.50134422969203 | 4.50037 (−2.2e-4) | 4.501344229692031 (**2e-16**) |
| AFair | 7.17446e-13 | 7.23432e-13 (+8e-3) | 7.17446e-13 (−2e-14) |
| topP | 0.6564177390911788 | 0.65560 (−1.3e-3) | 0.6564177390911689 (−2e-14) |
| topC | 137.4129258462951 | 136.475 (−6.8e-3) | 137.41292584628752 (−6e-14) |
| botP | 0.4720332372096204 | 0.47151 (−1.1e-3) | 0.47204113760301 (**+1.7e-5**) |
| botC | 61.46273552497792 | 61.168 (−4.8e-3) | 61.46700219884806 (+6.9e-5) |

Values from the unrounded refit: 2026-12-05 fair $107,773.5 / top $165,631.1 / bottom $40,800.0; 2029-09-02 top $302,660.9; 2030-07-29 bottom $101,887.3. All match the README's reference values to the dollar.

**What this means for the golden master:**

- The OLS fair line and conservative top line are the spec's algorithm exactly, and the tops are Coin Metrics `PriceUSD` at full precision. The test fixture must store **unrounded** Coin Metrics closes; the README's rounded prices move AFair by 0.8%.
- The bottom gap exponent is off by 1.7e-5 relative. No single change to a bottom price or date explains it (I solved for the value of each bottom that would match botP, and none also matches botC). It is probably a small difference in the prototype's script, such as the 2026 low's time of day (+0.025 d reproduces botP). Effect on outputs: ≤ $0.4 on the 2030 bottom. **Tolerance: 1e-4 relative on the bottom parameters, 1e-9 on the others.** Ask whether the original fitting script still exists; if so, diff it.
- In the fit, the binding top (the one that sets topC) is 2025-10-06, and the line passes through it exactly. The other tops sit 1.30×, 2.11×, 1.86× and 1.64× above the line. The bottom line passes through 2026-12-05; the earlier bottoms sit 1.11×, 1.51× and 1.40× above it.

---

## 4. Bottom anchoring and out-of-sample validity

**Method** ([`exp3_anchor.mjs`](#evidence-files)): score the bottom line at each held-out bottom's date as ln(actual low ÷ band). Two schemes:

- **Walk-forward** (no look-ahead): forecast each bottom using only extremes dated before it. Needs ≥2 earlier bottoms, so only 2022 and 2026 can be scored. With two in-sample bottoms, all three anchors coincide (the least-squares line passes through both points), so **only the 2026 forecast tells the anchors apart.**
- **Leave-one-cycle-out (LOCO):** refit without each cycle's tops and bottom. More folds, but it uses future cycles, so it measures fit stability, not forecasting.

Anchors: `latest` (through the latest low), `ls` (least-squares intercept of the gap regression), `blend 0.5` (geometric mean of the two coefficients).

| Fold | Actual | latest | ls | blend |
|---|---|---|---|---|
| WF → 2022-11-09 | $15,758 | band $20,465 (actual −23.0%) | same | same |
| WF → 2026-12-05 | $40,800 | $60,423 (−32.5%) | $63,141 (−35.4%) | $61,788 (−34.0%) |
| **WF mean \|log error\|** | | **0.327** | 0.349 | 0.338 |
| LOCO −cycle 1 (2015) | $176 | −40.7% | −46.7% | −43.8% |
| LOCO −cycle 2 (2018) | $3,185 | +56.2% | +28.1% | +40.8% |
| LOCO −cycle 3 (2022) | $15,758 | +35.2% | +22.3% | +28.4% |
| LOCO −cycle 4 (2026) | $40,800 | −34.2% | −37.7% | −36.0% |
| **LOCO mean \|log error\| / RMSE** | | 0.422 / 0.430 | **0.388** / 0.425 | 0.404 / **0.422** |

Negative means the actual low fell **below** the forecast band; positive means it stayed above.

Using the Dec 5 close ($43,255) instead of the intraday low gives the same ranking (WF: latest 0.298, ls 0.320, blend 0.309).

**In-sample, at the provisional low:** `latest` puts the band at $40,800 (0%), `blend` at $44,843 (+10%), `ls` at $48,836 (+20%). The spec says the band must sit "roughly at the provisional low within a stated tolerance". Only `latest` meets a tolerance tighter than ±10%.

**Top line, LOCO** (independent of the anchor): the held-out top was −73.5% (2013), +117.5% (2017), +76.8% / +57.2% (2021), −43.9% (2025) versus the line fitted without it. Positive means the top overshot the line, which is fine for a conservative line. But 2013 and 2025 fell far short of it, so the line wouldn't have "called" those tops.

**Recommendation:** default to **`latest`**. It wins the only honest (walk-forward) comparison, meets the in-sample tolerance, and is the prototype's choice. But the evidence is thin: one discriminating fold, and a 3-point difference. The bigger finding is that **out of sample, every anchor misses the bottom by 23–56%**, and in walk-forward the actual low always fell below the forecast band. The validation report should show this, and the band should be described as a fitted envelope, not a forecast.

### Sensitivity to the provisional low (anchor = latest)

| Dec 2026 low | nFair | botP | 2030-07-29 bottom | 2029-09-02 top |
|---|---|---|---|---|
| $43,255 (Dec 5 close) | 4.5227 | 0.4955 | $108,476 | $303,916 |
| **$40,800 (prototype)** | **4.5013** | **0.4720** | **$101,887** | **$302,661** |
| $38,000 | 4.4754 | 0.4453 | $94,394 | $301,197 |
| $35,000 | 4.4454 | 0.4166 | $86,396 | $299,588 |
| $30,000 | 4.3891 | 0.3688 | $73,155 | $296,807 |

A new low moves the bottom projection about 1:1 in percentage terms, but barely moves the top projection. This is the data behind your "what the default shows after the low moves" decision.

---

## 5. Uncertainty (bootstrap) and quantile-regression cross-check

### Bootstrap ([`exp4_boot.mjs`](#evidence-files))

Anchor = latest low in each draw. Projections are evaluated at the prototype's dates. p5 / p50 / p95:

| Resampling scheme | nFair | topP | botP | 2029-09-02 top | 2030-07-29 bottom |
|---|---|---|---|---|---|
| Case bootstrap, 20k draws (327 degenerate dropped) | 3.60 / 4.40 / 4.88 | −0.02 / 0.62 / 1.73 | −0.03 / 0.52 / 1.09 | $221k / $302k / $646k | $81k / $101k / $171k |
| Cycle bootstrap, 20k (2021 double top kept together) | 2.96 / 4.47 / 5.27 | 0.38 / 0.63 / 0.93 | 0.40 / 0.52 / 1.01 | $203k / $303k / $1.17M | $79k / $102k / $257k |
| All 286 subsets (≥2 tops, ≥2 bottoms) | 3.30 / 4.33 / 4.90 | −0.16 / 0.63 / 2.09 | −0.12 / 0.55 / 1.18 | $210k / $301k / $691k | $81k / $102k / $204k |
| Subsets that keep the Dec 2026 low (182) | 3.24 / 4.15 / 4.71 | −0.20 / 0.55 / 1.62 | −0.17 / 0.48 / 1.15 | $208k / $298k / $664k | $80k / $92k / $103k |

**Leave-one-out influence** (the extremes that matter):

| Dropped | nFair | topP | botP | 2029 top | 2030 bottom |
|---|---|---|---|---|---|
| (none) | 4.5013 | 0.656 | 0.472 | $302,661 | $101,887 |
| 2013 top | 4.0105 | 1.204 | 0.838 | $254,745 | $96,459 |
| **2025 top** | 4.6828 | 0.324 | 0.298 | **$548,071** | $103,266 |
| 2015 bottom | 4.1520 | 0.302 | 0.217 | $289,032 | $91,207 |
| **2026 low** | 4.6932 | 0.966 | 0.650 | $315,750 | **$156,706** |
| others | 4.47–4.53 | 0.60–0.69 | 0.43–0.51 | $299k–$305k | $100k–$103k |

**How wide:** the fair exponent's 90% range is about ±0.6 around 4.4. Gap exponents can turn negative in the tails, meaning the band widens instead of converging, which breaks the "converges on fair" invariant. The 2029 top spans roughly 0.7× to 2.2× the point estimate, and the 2030 bottom 0.8× to 1.7×. The upper tails come from dropping the latest top or low. Most of the spread comes from just four points: the first and latest top, and the first and latest bottom.

**For the plan:** if ranges are shown, the cycle bootstrap is the most defensible scheme (cycles are the independent unit). Draws with a non-positive gap exponent must be counted and reported, not silently dropped, because they violate the model's invariants. Whether to show the ranges is your call.

### Quantile regression ([`exp5_qr.mjs`](#evidence-files))

An exact two-parameter linear QR of ln price on ln t over every daily close. For a given slope the best intercept is a quantile; the profile loss is convex, so a golden-section search finds the optimum.

| Sample | q95 slope | q50 slope | q05 slope | Closes above conservative top | Closes below bottom line |
|---|---|---|---|---|---|
| 2010-07-18 → | 4.897 | 5.819 | 5.834 | 7.4% | 9.4% |
| 2013-01-01 → | 4.453 | 5.199 | 5.694 | 8.7% | 2.1% |

Conservative top line ÷ q95 (2013+ sample): 1.18 at the 2013 top, 0.88 at 2017, 0.77 at 2021, 0.72 at 2025, 0.71 today, 0.69 at 2029-09-02, 0.66 in 2035, 0.62 in 2050. The curves cross on 2015-08-31 (2017-03-16 with the full sample).

**Where and why they differ:**

1. **Shape.** Linear QR assumes a band of constant width in log space, parallel to the median. The model's band narrows as t^(−p). So after the curves cross in 2015–2017, the gap grows steadily into the projections.
2. **What sets the level.** QR puts 5% of all days above the line, so a cluster of days near any top pulls it up. The conservative top is set by its lowest-ratio top (2025-10-06), so it sits as low as that top allows. 7–9% of daily closes since 2013 sit above the conservative top, compared with 5% above q95.
3. **The lower side diverges more.** Today q05 is $72.5k (2013+ sample) against a bottom line of $40.8k. The current low is far below the 5th-percentile line, and QR's median slope (5.2) is much steeper than the model's fair slope (4.50).

The extremes-only fit gives a flatter, more conservative envelope than all-days QR. That is a design choice, not a bug, but the chart shouldn't present the two as interchangeable.

---

## 6. Charting library

**Method:** I built the same chart in four libraries: log-log axes; price, fair, top and bottom series; top and bottom markers; and a hover tooltip. The curves are sampled on a log grid that doesn't line up with the price dates. Then one Playwright script (playwright-core driving the system Edge 158) ran each page against the three chart rules, in dark mode and on a 375 px touch viewport. Versions: uPlot 1.6.32, ECharts 6.1.0 (tree-shaken core), Chart.js 4.6.2 (tree-shaken), Observable Plot 0.6.19. All passing pages passed three runs in a row with no page errors.

| | uPlot | ECharts core | **Chart.js 4** | Observable Plot |
|---|---|---|---|---|
| Rule 1: tooltip matched by date, each series once | PASS | PASS | PASS | PASS |
| Rule 2: year ticks, label on Jan 1 ±1 px | PASS (after a fix) | PASS | PASS | PASS (after a fix) |
| Rule 3: no shaded boxes | PASS | PASS | PASS | PASS |
| Dark mode / 375 px mobile | PASS / PASS | PASS / PASS | PASS / PASS | PASS / PASS |
| Finger-drag scrubbing | needed a handler | needed a handler | built in | built in |
| Custom lines (config + workarounds) | 18 + 10 | 23 + 4 | 21 + 15 | 18 + 4 |
| Library size, gzip (page minus 6.7 KB shared code) | **~24 KB** | ~175 KB | ~51 KB | ~97 KB |

**No library's default tooltip passes rule 1.** I ran three as baselines:

- **The prototype's Chart.js config:** at 2017-12-16 it shows `Cycle top: $19,641 | BTC price: $15,050`. That price is the Dec 9 value, and the three lines are missing.
- **ECharts' axis tooltip:** it snaps to the nearest x across all series, even with `snap:false`, and drops every series that has no point at that x.
- **uPlot's default legend:** the title is a raw number and the lines show `--`.

So the fix belongs in **shared code, not in the library**. The cursor maps to a day. Inside the price range it snaps to the nearest price date and shows that date; outside it, it uses the cursor's own day. Each line's value is its formula at that date. A marker row appears only when a marker has exactly that date. Each library just converts the cursor's pixel to a day (Chart.js `getValueForPixel`, uPlot `posToVal`). This fits the plan's "same model functions in build and browser" rule.

**Traps the test caught:**

- uPlot's log x axis drops "non-nice" ticks by default, so 10 of the 16 year labels rendered as "2009". Fix: `filter: (u, s) => s`.
- Plot's log label filter blanked custom year labels.
- ECharts' custom ticks are fixed at setup, so they don't update when the chart resizes.
- With 16 year labels at 375 px, labels sit 11–12 px apart in every library. Use about 7 ticks below 600 px width (2011, 2013, 2016, 2020, 2025, 2035, 2050).
- Whole-dollar rounding below $100 broke the 0.5% check: use 2 decimals below $100 and 1 below $1,000.

**Recommendation: Chart.js 4, tree-shaken, with a ~15-line date-tooltip plugin.**

- It uses public plugin hooks (plus the documented `afterBuildTicks` for year ticks).
- Tap and drag work with no extra code.
- It had no silent mislabelling.
- The prototype is already Chart.js.

**uPlot** is the runner-up: half the size, but the tooltip, touch handling and legend are all do-it-yourself, and its default silently produced wrong year labels. Pick it if page weight or very large daily series become the priority. **Reject ECharts** (3.5× the size, wrong-x tooltip) and **Plot** (2× the size, full SVG redraw on every resize).

**Caveats:**

- The test reads tick labels from library internals for Chart.js (`_labelItems`) and uPlot (`_splits`); those can change between versions.
- Touch was emulated, not tested on a real phone.
- The mouse moves in whole pixels (1 px ≈ 7–20 days on desktop), so the test accepts the date under the cursor ±1 px, then checks every value against that date.
- Dark mode is read once at load; a live OS theme switch isn't handled.

Spike: `scratchpad\chartspike\` (`node build.mjs && node test.mjs`); results in `test-output.txt`, `results.json`, `sizes.json`; screenshots `shot-*-{light,dark,mobile}.png`.

---

## 7. Hosting (official docs, read 2026-12-05)

| | GitHub Pages | Vercel Hobby |
|---|---|---|
| Private personal repo on a free account | **No.** Free plan has Pages "in public repositories" only. Pro is needed for private repos. Downgrading reportedly unpublishes the site (from a docs search result; page not read) | Yes (personal account). **Not** from an org-owned private repo |
| Site visibility | Public on the internet even if the repo is private (private Pages needs Enterprise Cloud) | Public unless you set Deployment Protection |
| Commercial use | No business hosting, e-commerce or SaaS. Non-commercial personal site is fine | "personal or non-commercial use" only |
| Limits | 1 GB site, 100 GB/month soft bandwidth, 10-minute deploy timeout | 100 deployments/day, 45-minute builds, 100 GB data transfer, 1M CDN requests |
| Daily data commit → redeploy | A push made with `GITHUB_TOKEN` does **not** start another workflow run. Fetch, commit and `deploy-pages` must happen in the same scheduled workflow (or use `workflow_dispatch`) | **Ambiguous docs** on whether a `github-actions[bot]` commit triggers a Hobby deploy. Community reports say non-owner authors are blocked. Safe options: a deploy hook (5 per project, 60 calls/hour, available on Hobby), or committing with your own name and noreply email |
| Actions cost | Private repos draw on the Free plan's $12/month compute allowance (a daily 1–2 min job is well inside it). Public repos are free | Same Actions cost for the data job |

Schedule caveats (both): scheduled runs can be delayed under load (worst at the top of the hour) and occasionally dropped. In **public** repos the schedule is disabled after 60 days without repo activity; whether bot commits count is not documented.

Alternatives: Cloudflare Pages Free (500 builds/month, no non-commercial clause found, private-repo support not stated explicitly). Netlify Free is now credit-based, and a daily production deploy (15 credits) would exceed the 300-credit monthly cap.

**Recommendation:** this depends on whether you have, or want, GitHub Pro (`gh api user` didn't return a plan field, so I couldn't check):

- **With Pro, or once the repo is public:** GitHub Pages. One workflow does fetch → validate → fit → commit → deploy. No third-party account, no bot-author question.
- **Private repo on GitHub Free:** Vercel Hobby, with the scheduled workflow calling a deploy hook after it commits.

The test deploy from a private repo (which the brief asks for) creates a repo and an external deployment, so I left it for the build phase, once you've picked the plan.

---

## Open items for the architecture step

- Ask for the prototype's original fitting script, to resolve the 1.7e-5 bottom-exponent gap (§3).
- The intraday low and the close-only source: decide between a Bitstamp low field and a manual override (§1).
- Your decisions from PROMPT.md, now with data behind them: the uncertainty display (§5), the default after the low moves (§4, sensitivity table), the halving range display (§2), and the GitHub plan (§7).

## Evidence files

All in `C:\Users\Mahmood\AppData\Local\Temp\claude\s\276117965193\scratchpad\`: `fetch.mjs`, `compare.mjs` → `compare.out`; `model.mjs`; `exp1_repro.mjs` → `exp1.out`, `exp1b.out`; `exp2_halving.mjs` → `exp2.out`; `exp3_anchor.mjs` → `exp3.out`; `exp4_boot.mjs` → `exp4.out`; `exp5_qr.mjs` → `exp5.out`; `data/*.json` (raw fetches); `chartspike/` (§6).
