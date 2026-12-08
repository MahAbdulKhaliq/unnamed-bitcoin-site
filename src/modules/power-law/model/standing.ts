// Where a price stands against every past day, measured by its place between the bottom and top lines.
import { dateOf, tOf, type UtcDate } from '../../../lib/time.ts';
import { bands } from './bands.ts';
import type { Extreme, Params } from './types.ts';

type Lines = ReturnType<typeof bands>;

/**
 * 0 on the bottom line, 1 on the top line, linear in log price between them (and beyond them outside). NaN when a
 * line is 0 or Infinity in floating point, as extreme typed settings can make it: there is no band to place a price in.
 */
export const bandPosition = (price: number, t: number, line: Lines) => {
  const lo = Math.log(line.bottom(t));
  const hi = Math.log(line.top(t));
  // With a gap slope the lines can cross; a day whose top is not above its bottom has no band either.
  return Number.isFinite(lo) && Number.isFinite(hi) && hi > lo ? (Math.log(price) - lo) / (hi - lo) : NaN;
};

/** Below fair, a day is ranked by how many days sat higher in the band; at or above fair, by how many sat lower. */
export type Side = 'below' | 'above';

/** How many of `others` are strictly worse (higher) or better (lower) than `x`, as the side's wording counts. */
export interface Share {
  n: number;
  count: number;
}

const share = (others: readonly number[], x: number, side: Side): Share => ({
  n: others.length,
  count: others.filter((v) => (side === 'below' ? v > x : v < x)).length,
});

export interface StandingEra extends Share {
  label: string;
  from: UtcDate;
  to: UtcDate;
}

export interface StandingExtreme {
  date: UtcDate;
  price: number;
  status: Extreme['status'];
  position: number;
  /** Against every other day to the latest. */
  toNow: Share;
  /** Against the days before it: as things stood then. */
  toThen: Share;
}

/**
 * "The lowest place in the band since Jan 12, 2017" (highest, above fair). `since` is the day that opens the earliest
 * stretch, a year or more with no day further out than today, after which at most MAX_APART days were further out: the
 * strongest claim the days allow. Null when that stretch opens with the data. `apart` are the days after the stretch that
 * were further out. With no such stretch the record is null.
 *
 * The `since` day is often a shallow edge of an earlier spell further out (Mar 2017 against the 2015-16 low), so the
 * record also gives that spell's deepest day: the spell runs back from `since` over days further out than today, until
 * a year or more passes without one. Null when `since` is itself the deepest.
 */
export interface StandingRecord {
  since: { date: UtcDate; position: number } | null;
  deepest: { date: UtcDate; position: number } | null;
  apart: UtcDate[];
}

/** The headline ranks today against the last three halving eras (2016 to now, as of 2026). */
export const RECENT_ERAS = 3;

const MIN_GAP_DAYS = 365;
const MAX_APART = 10;

/**
 * `beyond` are the days further out than today, `[t, position]`, oldest first; `startT` is the first day of the data.
 * The stretch from the start of the data to the first such day counts too: with only a few recent days further out,
 * `since` is null ("no day since Jul 18, 2010") and those days are `apart`.
 */
function findRecord(beyond: readonly (readonly [number, number])[], startT: number, nowT: number, side: Side): StandingRecord | null {
  if (!beyond.length) return { since: null, deepest: null, apart: [] };
  // Stretch i runs from beyond[i] (or the start of the data, i = -1) to the next day further out (or today).
  const gapAfter = (i: number) => (beyond[i + 1]?.[0] ?? nowT) - (i < 0 ? startT : beyond[i]![0]);
  let best = Math.max(-1, beyond.length - 1 - MAX_APART);
  while (best < beyond.length && gapAfter(best) < MIN_GAP_DAYS) best++;
  if (best === beyond.length) return null;
  const apart = beyond.slice(best + 1);
  if (best < 0) return { since: null, deepest: null, apart: apart.map(([t]) => dateOf(t)) };
  let first = best;
  while (first > 0 && beyond[first]![0] - beyond[first - 1]![0] < MIN_GAP_DAYS) first--;
  const further = (a: number, b: number) => (side === 'below' ? a < b : a > b);
  // From the since day back, so a tie keeps the since day: only a strictly deeper day is named.
  const deep = beyond.slice(first, best + 1).reduceRight((a, b) => (further(b[1], a[1]) ? b : a));
  const at = ([t, position]: readonly [number, number]) => ({ date: dateOf(t), position });
  return { since: at(beyond[best]!), deepest: deep === beyond[best] ? null : at(deep), apart: apart.map(([t]) => dateOf(t)) };
}

export interface Standing {
  now: { t: number; price: number; source: 'live' | 'close'; position: number; side: Side; from: UtcDate } & Share;
  record: StandingRecord | null;
  eras: StandingEra[];
  /** The headline's comparison: the last RECENT_ERAS halving eras, from the halving that opens them to now (owner, 2026-12-08). */
  recent: StandingEra;
  all: StandingEra;
  /** Cycle bottoms when today is below fair, tops when at or above. */
  extremes: StandingExtreme[];
}

export interface StandingInput {
  /** Daily closes `[t, close]`, oldest first: committed plus any fetched live. */
  days: readonly (readonly [number, number])[];
  /** Halving days, as t. */
  halvings: readonly number[];
  extremes: readonly Extreme[];
  params: Params;
  /** What is ranked: the live price, or the last close (a day in `days`). */
  now: { t: number; price: number; source: 'live' | 'close' };
}

/** Without gap slopes, the band exists at every t exactly when fair is positive and both gap coefficients are. */
export const hasBand = (p: Params) => p.AFair > 0 && p.topC > 0 && p.botC > 0;

/** Null when the settings give no band (see `hasBand`), or lines too extreme to place a day in: the page then says so. */
export function standing({ days, halvings, extremes, params, now }: StandingInput): Standing | null {
  if (!hasBand(params)) return null;
  const line = bands(params);
  const pos = days.map(([t, p]) => bandPosition(p, t, line));
  const x = bandPosition(now.price, now.t, line);
  // A line can still overflow or underflow to 0 or Infinity for extreme exponents or coefficients.
  if (!Number.isFinite(x) || !pos.every(Number.isFinite)) return null;
  // A gap slope can carry a line across fair: rank only when the top line is above fair and the bottom line below it on
  // every day, today included, as the page's message promises.
  const apartFromFair = (t: number) => line.top(t) > line.fair(t) && line.fair(t) > line.bottom(t);
  if (!apartFromFair(now.t) || !days.every(([t]) => apartFromFair(t))) return null;
  const side: Side = now.price >= line.fair(now.t) ? 'above' : 'below';
  // The ranked day is never compared with itself.
  const others = (keep: (t: number) => boolean, skip: number) => pos.filter((_, i) => days[i]![0] !== skip && keep(days[i]![0]));
  const self = now.source === 'close' ? now.t : NaN;

  const span = (label: string, keep: (t: number) => boolean): StandingEra | null => {
    const ts = days.map(([t]) => t).filter(keep);
    if (!ts.length) return null;
    return { label, from: dateOf(ts[0]!), to: dateOf(ts.at(-1)!), ...share(others(keep, self), x, side) };
  };
  // The halving day opens the new era; the first era opens with the data and the last runs to now.
  const bounds = [...halvings].sort((a, b) => a - b);
  const eras = bounds
    .map((_, k) => k)
    .concat(bounds.length)
    .map((k) => {
      const lo = bounds[k - 1];
      const hi = bounds[k];
      const keep = (t: number) => (lo === undefined || t >= lo) && (hi === undefined || t < hi);
      const first = days.find(([t]) => keep(t));
      const label = `${dateOf(lo ?? first?.[0] ?? 0).slice(0, 4)} to ${hi === undefined ? 'now' : dateOf(hi).slice(0, 4)}`;
      return span(label, keep);
    })
    .filter((e): e is StandingEra => e !== null);

  const kind = side === 'below' ? 'bottom' : 'top';
  const ranked = extremes
    .filter((e) => e.kind === kind && e.status !== 'excluded')
    .map((e) => {
      const t = tOf(e.date);
      const p = bandPosition(e.price, t, line);
      return { date: e.date, price: e.price, status: e.status, position: p, toNow: share(others(() => true, t), p, side), toThen: share(others((d) => d < t, t), p, side) };
    });

  const all = span('All days', () => true)!;
  // With fewer halvings than that, the recent span is every day.
  const opens = bounds.length >= RECENT_ERAS ? bounds[bounds.length - RECENT_ERAS]! : -Infinity;
  const recent = span(`Last ${RECENT_ERAS} eras`, (t) => t >= opens) ?? all;
  // Further out than today: lower in the band below fair, higher above it. Days are oldest first, so these are too.
  const beyond = days.flatMap(([t], i) => (t !== self && (side === 'below' ? pos[i]! < x : pos[i]! > x) ? [[t, pos[i]!] as const] : []));
  return { now: { ...now, position: x, side, from: all.from, n: all.n, count: all.count }, record: findRecord(beyond, days[0]![0], now.t, side), eras, recent, all, extremes: ranked };
}
