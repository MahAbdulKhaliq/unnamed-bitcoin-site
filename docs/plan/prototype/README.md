# Prototypes

## v1-simple-power-law.html

Copied 2026-12-05 from `Documents\BTC Theories\btc_power_law_with_projected_cycles.html` (last changed 2026-07-18).

**This is an earlier, simpler model, not the one in PROMPT.md.** Do not use it as the golden master.

| | v1 (this file) | PROMPT.md spec |
|---|---|---|
| Lines | Three plain power laws: top n=2.883, fair n=3.843, bottom n=4.803 | Fair power law (n≈4.50) with top/bottom bands whose gap decays as t^(−p) (p≈0.656 / 0.472) |
| Extremes | 3 tops (2017, 2021, 2025), 2 bottoms (2018, 2022) | 6 tops incl. 2013 and the 2021 double top, 4 bottoms incl. 2015 and the Dec 2026 low |
| Parameters | Hard-coded constants | Fitted by a script from data |
| Projections | Fixed Oct 15 / Nov 15 dates | Halving + 500 / + 830 days |
| Library | Chart.js 4.4.1 | To be chosen by experiment |

Still useful as a record of the chart bugs the spec lists:

- The tooltip `filter` drops any series within 2% of a value already shown, so series that are close together (e.g. a marker on a line) hide each other.
- The tooltip uses `interaction: { mode: 'x' }` over curves sampled at different x positions, so values are matched by nearest point, not by date.
- Year ticks are forced with `afterBuildTicks` and matched within 1 day.

## v2-power-law-bands.html (the reference)

Copied 2026-12-05 from `Documents\BTC Theories\btc_power_law_with_projected_cycles_v2.html` (saved 2026-12-05). **This is the golden master** for PROMPT.md.

**Its settings** (the defaults for the adjustable curves):

| Parameter | Value |
|---|---|
| Fair exponent `nFair` | 4.50134422969203 |
| Fair coefficient `AFair` | 7.174459311325224e-13 |
| Top gap exponent `topP` | 0.6564177390911788 |
| Top gap coefficient `topC` | 137.4129258462951 |
| Bottom gap exponent `botP` | 0.4720332372096204 |
| Bottom gap coefficient `botC` | 61.46273552497792 |

Formulas: ln(Fair) = ln(AFair) + nFair·ln t; ln(Top) = ln(Fair) + topC·t^(−topP); ln(Bottom) = ln(Fair) − botC·t^(−botP); t = days since 2009-01-03 (UTC).

**Extremes used:** tops 2013-12-04 $1,135; 2017-12-16 $19,641; 2021-04-13 $63,446; 2021-11-08 $67,542; 2025-10-06 $124,824. Bottoms 2015-01-14 $176; 2018-12-15 $3,185; 2022-11-09 $15,758; 2026-12-05 $40,800 (intraday, provisional). Excluded: 2011-06-08 $29.03, 2011-11-18 $2.11.

**Reference values recomputed from those settings** (checked 2026-12-05 with a short script):

| Date | t (days) | Fair | Top | Bottom |
|---|---|---|---|---|
| 2026-12-05 | 6545 | $107,774 | $165,631 | $40,800 (passes through the low) |
| 2029-09-02 (projected top) | 7547 | $204,638 | **$302,661** | $82,522 |
| 2030-07-29 (projected bottom) | 7877 | $248,114 | $363,005 | **$101,887** |

**Data snapshot caveats:** the embedded price series is weekly samples of daily closes (Coin Metrics, Jan 2011 to May 23, 2026), then StatMuse month-end closes Jun to Oct 2026, then daily closes Nov 10 to Dec 4, 2026, plus a Dec 5 snapshot price of $43,255. It is not a full daily series, so the golden master should test the fit from the extreme points above, not from re-detecting extremes in this series.

**Known bugs it still has** (the spec's chart rules exist because of these):

- The tooltip `filter` still hides any non-price series within 2% of a value already shown.
- `interaction: { mode: 'x' }` matches series by nearest sampled point, not by date.
- Price-region colouring compares against the bottom line with a `* 1.0001` fudge factor.
- Tooltip labels special-case two hard-coded values ($40,800 and $43,255).
- Parameters are hard-coded constants; nothing is fitted in the page.
