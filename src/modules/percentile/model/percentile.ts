// Where the latest close sits among every daily close: overall, within each halving era, and relative to power-law fair.
import type { PriceRow } from '../../../lib/data/types.ts';
import { quantiles } from '../../../lib/stats/quantile.ts';
import { parseUtcDate, tOf, type UtcDate } from '../../../lib/time.ts';

export const BAND_PS = [0.05, 0.25, 0.5, 0.75, 0.95] as const;

/** How many of `values` are below, equal to and above `x`. */
export interface Position {
  n: number;
  below: number;
  equal: number;
  above: number;
}

export function position(values: readonly number[], x: number): Position {
  let below = 0;
  let above = 0;
  for (const v of values) {
    if (v < x) below++;
    else if (v > x) above++;
  }
  return { n: values.length, below, equal: values.length - below - above, above };
}

/** A stretch of days: the whole history, or one halving era. */
export interface Stretch {
  label: string;
  from: UtcDate;
  to: UtcDate;
  /** Where the latest value sits among this stretch's values. */
  position: Position;
  /** p5, p25, p50, p75, p95 of this stretch's values. */
  bands: number[];
}

const stretch = (label: string, dates: readonly UtcDate[], values: readonly number[], x: number): Stretch => ({
  label,
  from: dates[0]!,
  to: dates.at(-1)!,
  position: position(values, x),
  bands: quantiles(values, BAND_PS),
});

/**
 * Splits days at each halving (the halving day opens the new era) and summarises one value per day for every era
 * and for all days together. Eras with no days are left out.
 */
export function byEra(dates: readonly UtcDate[], values: readonly number[], halvings: readonly UtcDate[], x: number): { all: Stretch; eras: Stretch[] } {
  const bounds = [...halvings].sort();
  const eras: Stretch[] = [];
  for (let k = 0; k <= bounds.length; k++) {
    const lo = bounds[k - 1];
    const hi = bounds[k];
    const idx = dates.flatMap((d, i) => ((lo === undefined || d >= lo) && (hi === undefined || d < hi) ? [i] : []));
    if (!idx.length) continue;
    // Named by the halvings that open and close the era (the first era opens with the data).
    const label = `${(lo ?? dates[idx[0]!]!).slice(0, 4)}–${hi === undefined ? 'now' : hi.slice(0, 4)}`;
    eras.push(stretch(label, idx.map((i) => dates[i]!), idx.map((i) => values[i]!), x));
  }
  return { all: stretch('All days', dates, values, x), eras };
}

export interface PercentileReport {
  latest: { date: UtcDate; close: number; fair: number; ratio: number };
  /** The close itself. */
  close: { all: Stretch; eras: Stretch[] };
  /** The close divided by power-law fair on the same day. */
  toFair: { all: Stretch; eras: Stretch[] };
}

/** The full report for the latest day of `prices`, with `fair` giving power-law fair price at day t. */
export function percentileReport(prices: readonly PriceRow[], halvings: readonly UtcDate[], fair: (t: number) => number): PercentileReport {
  const dates = prices.map((r) => parseUtcDate(r[0]));
  const closes = prices.map((r) => r[1]);
  const ratios = prices.map((r, i) => r[1] / fair(tOf(dates[i]!)));
  const last = prices.length - 1;
  return {
    latest: { date: dates[last]!, close: closes[last]!, fair: fair(tOf(dates[last]!)), ratio: ratios[last]! },
    close: byEra(dates, closes, halvings, closes[last]!),
    toFair: byEra(dates, ratios, halvings, ratios[last]!),
  };
}
