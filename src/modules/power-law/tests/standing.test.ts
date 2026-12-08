import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { BtcHalvings, BtcUsdDaily } from '../../../lib/data/types.ts';
import { dateOf, parseUtcDate, tOf } from '../../../lib/time.ts';
import { bands } from '../model/bands.ts';
import { latestFit } from '../model/latest.ts';
import { bandPosition, standing } from '../model/standing.ts';
import type { Extreme, Params } from '../model/types.ts';

/** standing() for settings that have a band, where it always returns a result. */
const rank = (...a: Parameters<typeof standing>) => standing(...a)!;

const d = parseUtcDate;
// Fair is e^0 * t^0 = 1 everywhere; the top line is e^1 and the bottom line e^-1 at every t.
const flat: Params = { nFair: 0, AFair: 1, topP: 0, topC: 1, botP: 0, botC: 1 };
const ext = (kind: Extreme['kind'], date: string, price: number, status: Extreme['status'] = 'confirmed'): Extreme => ({ kind, date: d(date), price, basis: 'close', status, source: 'detected' });

describe('bandPosition', () => {
  const line = bands(flat);
  test('0 on the bottom line, 1 on the top, 0.5 at the log midpoint, linear in log price beyond', () => {
    expect(bandPosition(Math.E ** -1, 100, line)).toBeCloseTo(0, 9);
    expect(bandPosition(Math.E, 100, line)).toBeCloseTo(1, 9);
    expect(bandPosition(1, 100, line)).toBeCloseTo(0.5, 9);
    expect(bandPosition(Math.E ** 2, 100, line)).toBeCloseTo(1.5, 9);
  });
});

describe('standing', () => {
  // Days t = 1..6 with log prices -0.8, -0.4, 0, 0.4, 0.8, -0.4: positions 0.1, 0.3, 0.5, 0.7, 0.9, 0.3.
  const days = [-0.8, -0.4, 0, 0.4, 0.8, -0.4].map((lp, i) => [i + 1, Math.exp(lp)] as const);

  test('below fair counts the days higher in the band; the ranked close is left out and ties count as neither', () => {
    const s = rank({ days, halvings: [], extremes: [], params: flat, now: { t: 6, price: days[5]![1], source: 'close' } });
    expect(s.now.side).toBe('below');
    expect(s.now.position).toBeCloseTo(0.3, 9);
    // Others: 0.1, 0.3, 0.5, 0.7, 0.9. Higher: 3. The tie at t = 2 is neither.
    expect({ n: s.now.n, count: s.now.count }).toEqual({ n: 5, count: 3 });
  });

  test('at or above fair counts the days lower in the band; a live price is compared with every close', () => {
    const s = rank({ days, halvings: [], extremes: [], params: flat, now: { t: 7, price: Math.exp(0.4), source: 'live' } });
    expect(s.now.side).toBe('above');
    // All six: 0.1, 0.3, 0.5, 0.7, 0.9, 0.3. Lower than 0.7: 4.
    expect({ n: s.now.n, count: s.now.count }).toEqual({ n: 6, count: 4 });
    expect(rank({ days, halvings: [], extremes: [], params: flat, now: { t: 7, price: 1, source: 'live' } }).now.side).toBe('above');
  });

  test('extremes on today\'s side, never excluded ones, ranked to now and as things stood then', () => {
    const extremes = [ext('bottom', dateOf(2), Math.exp(-0.4)), ext('bottom', dateOf(1), Math.exp(-0.8), 'excluded'), ext('top', dateOf(5), Math.exp(0.8))];
    const s = rank({ days, halvings: [], extremes, params: flat, now: { t: 6, price: days[5]![1], source: 'close' } });
    expect(s.extremes.map((e) => e.date)).toEqual([dateOf(2)]);
    const [b] = s.extremes;
    // Position 0.3. To now, others are 0.1, 0.5, 0.7, 0.9, 0.3: 3 higher. Then, only t = 1 (0.1): 0 higher.
    expect(b!.toNow).toEqual({ n: 5, count: 3 });
    expect(b!.toThen).toEqual({ n: 1, count: 0 });
    const up = rank({ days, halvings: [], extremes, params: flat, now: { t: 7, price: 2, source: 'live' } });
    expect(up.extremes.map((e) => e.date)).toEqual([dateOf(5)]);
    // Position 0.9 above fair: to now, the other five are all lower; then, the four before it are.
    expect(up.extremes[0]!.toNow).toEqual({ n: 5, count: 5 });
    expect(up.extremes[0]!.toThen).toEqual({ n: 4, count: 4 });
  });

  test('eras split on halving days, the halving day opening the new era', () => {
    const s = rank({ days, halvings: [3, 5], extremes: [], params: flat, now: { t: 6, price: days[5]![1], source: 'close' } });
    expect(s.eras.map((e) => [e.from, e.to, e.n])).toEqual([
      [s.all.from, '2009-01-05', 2],
      ['2009-01-06', '2009-01-07', 2],
      // The ranked close (t = 6) is in this era but not in its own comparison set.
      ['2009-01-08', '2009-01-09', 1],
    ]);
    expect(s.eras.map((e) => e.label)).toEqual(['2009 to 2009', '2009 to 2009', '2009 to now']);
    expect(s.eras.map((e) => e.count)).toEqual([0, 2, 1]);
  });

  test('the headline share covers the last three eras, from the halving that opens them; with fewer halvings, every day', () => {
    const close = { t: 6, price: days[5]![1], source: 'close' as const };
    const s = rank({ days, halvings: [2, 3, 5], extremes: [], params: flat, now: close });
    // Three halvings make four eras; the last three open at the first halving (t = 2), so only the first era is left out.
    expect(s.recent.from).toBe(dateOf(2));
    expect(s.recent.n).toBe(s.eras.slice(-3).reduce((k, e) => k + e.n, 0));
    expect(s.recent.count).toBe(s.eras.slice(-3).reduce((k, e) => k + e.count, 0));
    const few = rank({ days, halvings: [3, 5], extremes: [], params: flat, now: close });
    expect(few.recent).toEqual({ ...few.all, label: few.recent.label });
  });
});

describe('the lowest (highest) place since', () => {
  // Log prices on a flat band: position = (lp + 1) / 2, so -0.5 is 0.25, below fair; 0.5 is 0.75, above it.
  const at = (pairs: [number, number][]) => pairs.map(([t, lp]) => [t, Math.exp(lp)] as const);
  const now = (t: number, lp: number) => ({ t, price: Math.exp(lp), source: 'close' as const });
  const recordOf = (pairs: [number, number][], t: number, lp: number) => {
    const r = rank({ days: at([...pairs, [t, lp]]), halvings: [], extremes: [], params: flat, now: now(t, lp) }).record;
    // Positions to 9 places, so the expectations can be written exactly.
    const fix = (d: { date: string; position: number } | null) => d && { ...d, position: +d.position.toFixed(9) };
    return r && { ...r, since: fix(r.since), deepest: fix(r.deepest) };
  };
  const day = (t: number, lp: number) => ({ date: dateOf(t), position: +((lp + 1) / 2).toFixed(9) });

  test('no day further out is a record over every day', () => {
    expect(recordOf([[1, 0], [500, -0.2]], 900, -0.5)).toEqual({ since: null, deepest: null, apart: [] });
  });

  test('the day opening the longest stretch of a year or more, the deepest day of the spell before it, and the few days lower after it', () => {
    // Lower than -0.5 on days 10 and 20, then nothing lower until days 898 and 899.
    const pairs: [number, number][] = [[10, -0.9], [20, -0.6], [400, 0], [898, -0.7], [899, -0.8]];
    expect(recordOf(pairs, 900, -0.5)).toEqual({ since: day(20, -0.6), deepest: day(10, -0.9), apart: [dateOf(898), dateOf(899)] });
    // With nothing lower after day 20, the stretch runs to today.
    expect(recordOf(pairs.slice(0, 3), 900, -0.5)).toEqual({ since: day(20, -0.6), deepest: day(10, -0.9), apart: [] });
  });

  test('the spell ends a year back with no day further out; no deepest day when the since day is it', () => {
    // Twelve days 490..500 and 600 rule out the stretch after day 10, so the record is the stretch after day 600. Its
    // spell runs back over days 490..600, not to day 10, 480 days earlier: the deepest is day 495.
    const spell = Array.from({ length: 11 }, (_, i): [number, number] => [490 + i, i === 5 ? -0.8 : -0.55]);
    expect(recordOf([[10, -1.5], ...spell, [600, -0.6]], 1200, -0.5)).toEqual({ since: day(600, -0.6), deepest: day(495, -0.8), apart: [] });
    expect(recordOf([[10, -0.6], [20, -0.9], [400, 0]], 900, -0.5)).toEqual({ since: day(20, -0.9), deepest: null, apart: [] });
  });

  test('the earliest stretch of a year that at most 10 days follow wins, the strongest claim', () => {
    // After day 10, 490 days with nothing lower; days 500 and 600 come after it, so it is "since day 10, apart from two".
    expect(recordOf([[10, -1.5], [500, -0.8], [600, -0.6]], 1200, -0.5)).toEqual({ since: day(10, -1.5), deepest: null, apart: [dateOf(500), dateOf(600)] });
    // The longest stretch (days 10 to 800) is followed by twelve lower days, so a later, shorter one is used rather than none.
    const many = Array.from({ length: 11 }, (_, i): [number, number] => [800 + i, -0.9]);
    expect(recordOf([[10, -0.9], ...many, [1200, -0.6]], 1600, -0.5)).toEqual({ since: day(810, -0.9), deepest: null, apart: [dateOf(1200)] });
  });

  test('only a few recent days further out: no earlier day, with those days set apart', () => {
    expect(recordOf([[1, 0], [500, -0.2], [898, -0.9], [899, -0.7]], 900, -0.5)).toEqual({ since: null, deepest: null, apart: [dateOf(898), dateOf(899)] });
  });

  test('no record when the stretch is under a year or broken by too many days', () => {
    expect(recordOf([[600, -0.9], [700, 0]], 900, -0.5)).toBeNull();
    const many = Array.from({ length: 11 }, (_, i): [number, number] => [880 + i, -0.9]);
    expect(recordOf([[10, -0.9], ...many], 900, -0.5)).toBeNull();
  });

  test('above fair it is the highest place and the highest day of the spell; ties are not further out', () => {
    expect(recordOf([[10, 0.9], [20, 0.5], [400, 0]], 900, 0.5)).toEqual({ since: day(10, 0.9), deepest: null, apart: [] });
    expect(recordOf([[10, 0.95], [20, 0.6], [400, 0]], 900, 0.5)).toEqual({ since: day(20, 0.6), deepest: day(10, 0.95), apart: [] });
  });
});

describe('real data', () => {
  const read = <T>(rel: string) => JSON.parse(readFileSync(new URL(`../../../../data/${rel}`, import.meta.url), 'utf8')) as T;
  const prices = read<BtcUsdDaily>('prices/btc-usd.json').rows;
  const halvings = read<BtcHalvings>('chain/halvings.json').past.map((h) => d(h.date));
  const asOf = d(prices.at(-1)![0]);
  const { params, extremes } = latestFit(prices, halvings, asOf);
  const days = prices.map(([date, c]) => [tOf(d(date)), c] as const);
  const last = days.at(-1)!;
  const s = rank({ days, halvings: halvings.map(tOf), extremes, params, now: { t: last[0], price: last[1], source: 'close' } });

  test('the latest close and the 2022 bottom, recomputed directly from the line formulas', () => {
    // Independent of standing.ts: the band position written out from the fitted params.
    const at = (t: number, p: number) => {
      const lnFair = Math.log(params.AFair) + params.nFair * Math.log(t);
      const lo = lnFair - params.botC * t ** -params.botP;
      const hi = lnFair + params.topC * t ** -params.topP;
      return (Math.log(p) - lo) / (hi - lo);
    };
    const x = at(last[0], last[1]);
    expect(s.now.side).toBe('below');
    expect(s.now.position).toBeCloseTo(x, 12);
    expect(s.now.count).toBe(days.slice(0, -1).filter(([t, p]) => at(t, p) > x).length);
    expect(s.now.n).toBe(days.length - 1);

    const b22 = extremes.find((e) => e.kind === 'bottom' && e.date.startsWith('2022'))!;
    const row = s.extremes.find((e) => e.date === b22.date)!;
    const t22 = tOf(b22.date);
    const y = at(t22, b22.price);
    expect(row.position).toBeCloseTo(y, 12);
    expect(row.toNow.count).toBe(days.filter(([t, p]) => t !== t22 && at(t, p) > y).length);
    expect(row.toThen).toEqual({ n: days.filter(([t]) => t < t22).length, count: days.filter(([t, p]) => t < t22 && at(t, p) > y).length });
    expect(s.eras.reduce((k, e) => k + e.n, 0)).toBe(s.all.n);
  });
});

test('settings without a band give no ranking instead of NaN or Infinity', () => {
  const days = [[10, 1] as const];
  const now = { t: 10, price: 1, source: 'close' as const };
  // botC 1e6 underflows the bottom line to 0; a top exponent of -800 overflows the top line.
  for (const p of [{ ...flat, topC: -1 }, { ...flat, botC: 0 }, { ...flat, AFair: -1 }, { ...flat, botC: 1e6 }, { ...flat, topC: 1, topP: -800 }]) expect(standing({ days, halvings: [], extremes: [], params: p, now })).toBeNull();
  expect(standing({ days, halvings: [], extremes: [], params: flat, now })).not.toBeNull();
});
