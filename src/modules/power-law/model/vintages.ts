import type { UtcDate } from '../../../lib/time.ts';
import type { Anchor, Extreme, Params } from './types.ts';

/** What the model said as of one day: the fitted params and the extremes they came from. */
export interface Vintage {
  asOf: UtcDate;
  /** `live`: written by the daily run. `reconstructed`: rebuilt later from data cut to `asOf`. */
  kind: 'live' | 'reconstructed';
  anchor: Anchor;
  params: Params;
  extremes: Extreme[];
}

/** One `vintages/<year>.json`: that year's vintages in `asOf` order, append-only. */
export interface VintageFile {
  schemaVersion: 1;
  dataset: 'power-law-vintages';
  year: number;
  vintages: Vintage[];
}

/** Two vintages describe the same model when anchor, params and extremes all match. */
export const sameModel = (a: Vintage, b: Vintage): boolean =>
  JSON.stringify([a.anchor, a.params, a.extremes]) === JSON.stringify([b.anchor, b.params, b.extremes]);

/** "What the model said on date D": the latest vintage with `asOf` ≤ D, or undefined before the first. */
export function vintageOn(vintages: readonly Vintage[], date: UtcDate): Vintage | undefined {
  let found: Vintage | undefined;
  for (const v of vintages) if (v.asOf <= date) found = v;
  return found;
}
