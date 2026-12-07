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
 * ln Fair = ln AFair + nFair·ln t; ln Top = ln Fair + topC·t^−topP + topS·ln t; ln Bottom = ln Fair − botC·t^−botP + botS·ln t,
 * with t in days since GENESIS. The slopes are 0 when absent: the fit never sets them. With a gap exponent of 0 a slope
 * makes that line its own power law, as in the Traditional preset.
 */
/** The six numbers a fit produces. */
export interface FitParams {
  nFair: number;
  AFair: number;
  topP: number;
  topC: number;
  botP: number;
  botC: number;
}

export interface Params extends FitParams {
  topS?: number;
  botS?: number;
}

/** Params with both slopes set: what a view, the form and the URL carry. */
export type ViewParams = Required<Params>;

/** How botC is set: through the latest low, the least-squares intercept, or a log-space blend (1 = latest, 0 = ls). */
export type Anchor = 'latest' | 'ls' | { blend: number };
