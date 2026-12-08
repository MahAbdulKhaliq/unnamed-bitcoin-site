import { addDays, tOf, type UtcDate } from '../../../lib/time.ts';
import { bands } from './bands.ts';
import type { Extreme, Params } from './types.ts';

type Kind = Extreme['kind'];

/** Days from a halving to a cycle extreme. */
export interface OffsetRange {
  min: number;
  mean: number;
  max: number;
}

/** A halving date, with the forecast's range (equal to `date` for an assumed halving). */
export interface FutureHalving {
  date: UtcDate;
  earliest: UtcDate;
  latest: UtcDate;
}

export interface Projection {
  kind: Kind;
  halving: UtcDate;
  /** The marker: halving date + mean offset. */
  date: UtcDate;
  /** Earliest halving + shortest offset … latest halving + longest offset. */
  earliest: UtcDate;
  latest: UtcDate;
  /** The top or bottom line at `date`. */
  price: number;
}

const daysBetween = (from: UtcDate, to: UtcDate) => tOf(to) - tOf(from);

/**
 * Offsets of confirmed extremes of one kind from the halving before them (RESEARCH §2). A cycle with
 * two tops counts its last one; provisional and excluded extremes are left out.
 */
export function offsetRange(extremes: readonly Extreme[], pastHalvings: readonly UtcDate[], kind: Kind): OffsetRange {
  const halvings = [...pastHalvings].sort();
  const lastPerCycle = new Map<UtcDate, number>();
  for (const e of extremes) {
    if (e.kind !== kind || e.status !== 'confirmed') continue;
    const h = halvings.findLast((d) => d <= e.date);
    if (h) lastPerCycle.set(h, Math.max(lastPerCycle.get(h) ?? -Infinity, daysBetween(h, e.date)));
  }
  const xs = [...lastPerCycle.values()];
  if (xs.length === 0) throw new RangeError(`There is no confirmed ${kind} after a halving to measure an offset from`);
  return { min: Math.min(...xs), mean: xs.reduce((a, b) => a + b, 0) / xs.length, max: Math.max(...xs) };
}

export const measureOffsets = (extremes: readonly Extreme[], pastHalvings: readonly UtcDate[]): Record<Kind, OffsetRange> => ({
  top: offsetRange(extremes, pastHalvings, 'top'),
  bottom: offsetRange(extremes, pastHalvings, 'bottom'),
});

/**
 * One top and one bottom per future halving, priced on the fitted lines. With `leanToYearEnd` (the chart's view, owner
 * 2026-12-08) each range keeps its start and runs to 31 December of the year its latest date falls in, since past tops
 * and bottoms came late in the year; the marker moves to the middle of that range, but never earlier than the mean.
 */
export function projectCycles(p: Params, halvings: readonly FutureHalving[], offsets: Record<Kind, OffsetRange>, opts: { leanToYearEnd?: boolean } = {}): Projection[] {
  const line = bands(p);
  return halvings.flatMap((h) =>
    (['top', 'bottom'] as const).map((kind) => {
      const o = offsets[kind];
      const earliest = addDays(h.earliest, o.min);
      let date = addDays(h.date, Math.round(o.mean));
      let latest = addDays(h.latest, o.max);
      if (opts.leanToYearEnd) {
        latest = `${latest.slice(0, 4)}-12-31` as UtcDate;
        const middle = addDays(earliest, Math.round(daysBetween(earliest, latest) / 2));
        if (middle > date) date = middle;
      }
      return { kind, halving: h.date, date, earliest, latest, price: line[kind](tOf(date)) };
    }),
  );
}
