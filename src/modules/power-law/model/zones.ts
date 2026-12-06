import { parseUtcDate, tOf } from '../../../lib/time.ts';
import { bands } from './bands.ts';
import type { Params } from './types.ts';

/** Where a close sits against the lines on its own date. Before 2013 the model isn't fitted, so it is `early`. */
export type Zone = 'early' | 'above' | 'between' | 'below';

/** The first day the price is judged against the lines. */
export const ZONES_FROM = tOf(parseUtcDate('2013-01-01'));

/** One zone per close, comparing each close with the top and bottom lines at its own t (no tolerance). */
export function priceZones(prices: readonly (readonly [number, number])[], p: Params): Zone[] {
  const line = bands(p);
  return prices.map(([t, close]) => (t < ZONES_FROM ? 'early' : close > line.top(t) ? 'above' : close < line.bottom(t) ? 'below' : 'between'));
}

/** Indices of the first close above the top line in each halving cycle (the stretch from one halving to the next). */
export function breaches(prices: readonly (readonly [number, number])[], zones: readonly Zone[], halvingTs: readonly number[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  prices.forEach(([t], i) => {
    if (zones[i] !== 'above') return;
    const cycle = halvingTs.filter((h) => h <= t).length;
    if (seen.has(cycle)) return;
    seen.add(cycle);
    out.push(i);
  });
  return out;
}
