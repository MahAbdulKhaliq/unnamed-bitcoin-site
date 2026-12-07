import type { Params } from './types.ts';

/** The three lines as functions of t (days since GENESIS). */
export function bands(p: Params) {
  const lnFair = (t: number) => Math.log(p.AFair) + p.nFair * Math.log(t);
  return {
    fair: (t: number) => Math.exp(lnFair(t)),
    top: (t: number) => Math.exp(lnFair(t) + p.topC * t ** -p.topP + (p.topS ?? 0) * Math.log(t)),
    bottom: (t: number) => Math.exp(lnFair(t) - p.botC * t ** -p.botP + (p.botS ?? 0) * Math.log(t)),
  };
}
