import { ols } from '../../../lib/stats/ols.ts';
import { tOf } from '../../../lib/time.ts';
import type { Anchor, Extreme, FitParams } from './types.ts';

const included = (extremes: readonly Extreme[], kind: Extreme['kind']) => extremes.filter((e) => e.kind === kind && e.status !== 'excluded');

/** Whether `fit` has enough points: at least 2 included tops and 2 included bottoms. */
export const hasEnoughCycles = (extremes: readonly Extreme[]): boolean => included(extremes, 'top').length >= 2 && included(extremes, 'bottom').length >= 2;

/**
 * The spec's fit (PROMPT.md, RESEARCH §3):
 * 1. OLS of ln price on ln t through the tops and through the bottoms; fair is their log-space midpoint.
 * 2. Each extreme's log gap to fair is regressed on ln t to give the gap exponent.
 * 3. topC is lowered until every top is on or above the top line; botC follows the anchor.
 */
export function fit(extremes: readonly Extreme[], { anchor }: { anchor: Anchor }): FitParams {
  // Sorted so float summation, and therefore the fit, never depends on the input order.
  const points = (kind: Extreme['kind']) =>
    included(extremes, kind)
      .map((e) => ({ date: e.date, t: tOf(e.date), price: e.price }))
      .sort((a, b) => a.t - b.t || a.price - b.price);
  const tops = points('top');
  const bottoms = points('bottom');
  if (!hasEnoughCycles(extremes)) throw new RangeError(`The fit needs at least 2 tops and 2 bottoms (got ${tops.length} and ${bottoms.length})`);

  const logFit = (ps: typeof tops) => ols(ps.map((p) => Math.log(p.t)), ps.map((p) => Math.log(p.price)));
  const top = logFit(tops);
  const bot = logFit(bottoms);
  const nFair = (top.slope + bot.slope) / 2;
  const lnAFair = (top.intercept + bot.intercept) / 2;
  const lnFair = (t: number) => lnAFair + nFair * Math.log(t);

  const gaps = (ps: typeof tops, side: 1 | -1, kind: string) =>
    ps.map((p) => {
      const gap = side * (Math.log(p.price) - lnFair(p.t));
      if (!(gap > 0)) throw new RangeError(`${kind} ${p.date} is not ${side > 0 ? 'above' : 'below'} fair`);
      return { t: p.t, gap };
    });
  const topGaps = gaps(tops, 1, 'top');
  const botGaps = gaps(bottoms, -1, 'bottom');
  const gapFit = (gs: typeof topGaps) => ols(gs.map((g) => Math.log(g.t)), gs.map((g) => Math.log(g.gap)));

  const topP = -gapFit(topGaps).slope;
  const topC = Math.min(...topGaps.map((g) => g.gap * g.t ** topP));

  const botReg = gapFit(botGaps);
  const botP = -botReg.slope;
  const latest = botGaps.reduce((a, b) => (b.t > a.t ? b : a));
  const lnCLatest = Math.log(latest.gap * latest.t ** botP);
  const w = anchor === 'latest' ? 1 : anchor === 'ls' ? 0 : anchor.blend;
  if (!(w >= 0 && w <= 1)) throw new RangeError(`The anchor blend must be between 0 and 1 (got ${w})`);
  const botC = Math.exp(w * lnCLatest + (1 - w) * botReg.intercept);

  return { nFair, AFair: Math.exp(lnAFair), topP, topC, botP, botC };
}
