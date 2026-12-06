import type { UtcDate } from '../../../lib/time.ts';

/** A cycle top or bottom. Only `confirmed` and `provisional` extremes enter the fit. */
export interface Extreme {
  kind: 'top' | 'bottom';
  date: UtcDate;
  price: number;
  /** `close`: a Coin Metrics daily close. `intraday`: a Bitstamp daily low, found only in vintages from before every extreme used closes. */
  basis: 'close' | 'intraday';
  status: 'confirmed' | 'provisional' | 'excluded';
  source: 'detected' | 'override';
}

/**
 * ln Fair = ln AFair + nFair·ln t; ln Top = ln Fair + topC·t^−topP; ln Bottom = ln Fair − botC·t^−botP,
 * with t in days since GENESIS.
 */
export interface Params {
  nFair: number;
  AFair: number;
  topP: number;
  topC: number;
  botP: number;
  botC: number;
}

/** How botC is set: through the latest low, the least-squares intercept, or a log-space blend (1 = latest, 0 = ls). */
export type Anchor = 'latest' | 'ls' | { blend: number };
