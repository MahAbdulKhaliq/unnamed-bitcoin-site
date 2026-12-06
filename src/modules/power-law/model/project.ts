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
 * Offsets of confirmed extremes from the halving before them (RESEARCH §2). A cycle with two
 * tops counts its last one; provisional and excluded extremes are left out.
 */
export function measureOffsets(extremes: readonly Extreme[], pastHalvings: readonly UtcDate[]): Record<Kind, OffsetRange> {
  const halvings = [...pastHalvings].sort();
  const lastPerCycle = new Map<string, number>();
  for (const e of extremes) {
    if (e.status !== 'confirmed') continue;
    const h = halvings.findLast((d) => d <= e.date);
    if (!h) continue;
    const key = `${e.kind} ${h}`;
    lastPerCycle.set(key, Math.max(lastPerCycle.get(key) ?? -Infinity, daysBetween(h, e.date)));
  }
  const range = (kind: Kind): OffsetRange => {
    const xs = [...lastPerCycle].filter(([k]) => k.startsWith(`${kind} `)).map(([, v]) => v);
    if (xs.length === 0) throw new RangeError(`There is no confirmed ${kind} after a halving to measure an offset from`);
    return { min: Math.min(...xs), mean: xs.reduce((a, b) => a + b, 0) / xs.length, max: Math.max(...xs) };
  };
  return { top: range('top'), bottom: range('bottom') };
}

/** One top and one bottom per future halving, priced on the fitted lines. */
export function projectCycles(p: Params, halvings: readonly FutureHalving[], offsets: Record<Kind, OffsetRange>): Projection[] {
  const line = bands(p);
  return halvings.flatMap((h) =>
    (['top', 'bottom'] as const).map((kind) => {
      const o = offsets[kind];
      const date = addDays(h.date, Math.round(o.mean));
      return { kind, halving: h.date, date, earliest: addDays(h.earliest, o.min), latest: addDays(h.latest, o.max), price: line[kind](tOf(date)) };
    }),
  );
}
