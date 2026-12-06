import type { PriceRow } from '../../../lib/data/types.ts';
import type { UtcDate } from '../../../lib/time.ts';
import config from '../config/extremes.json' with { type: 'json' };
import { detectExtremes, type ExtremesConfig } from './extremes.ts';
import { fit } from './fit.ts';
import type { Extreme, Params } from './types.ts';

/** The site's default model as of `asOf`: the detected extremes and the fit anchored through the latest low. */
export function latestFit(prices: readonly PriceRow[], halvings: readonly UtcDate[], asOf: UtcDate): { extremes: Extreme[]; params: Params } {
  const extremes = detectExtremes(prices, halvings, config as ExtremesConfig, asOf);
  return { extremes, params: fit(extremes, { anchor: 'latest' }) };
}
