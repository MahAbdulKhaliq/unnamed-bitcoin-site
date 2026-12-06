import type { UtcDate } from '../../../lib/time.ts';
import type { Extreme } from './types.ts';

/** The included extremes after one halving and before the next. Cycle 1 follows the first halving. */
export interface Cycle {
  n: number;
  halving: UtcDate;
  tops: Extreme[];
  bottoms: Extreme[];
}

export function cyclesOf(extremes: readonly Extreme[], halvings: readonly UtcDate[]): Cycle[] {
  const hs = [...halvings].sort();
  return hs.map((halving, i) => {
    const next = hs[i + 1];
    const inCycle = extremes.filter((e) => e.status !== 'excluded' && e.date >= halving && (next === undefined || e.date < next));
    return { n: i + 1, halving, tops: inCycle.filter((e) => e.kind === 'top'), bottoms: inCycle.filter((e) => e.kind === 'bottom') };
  });
}
