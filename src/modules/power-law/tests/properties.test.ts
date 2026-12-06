import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { addDays, dateOf, parseUtcDate, tOf } from '../../../lib/time.ts';
import { bands } from '../model/bands.ts';
import { fit } from '../model/fit.ts';
import { checkInvariants } from '../model/invariants.ts';
import type { Anchor, Extreme, Params } from '../model/types.ts';

const RUNS = { numRuns: 500 };

/** Cycle extreme dates of the real history; generated cycles jitter around them. */
const TOP_DATES = ['2013-12-04', '2017-12-16', '2021-04-13', '2021-11-08', '2025-10-06'];
const BOTTOM_DATES = ['2015-01-14', '2018-12-15', '2022-11-09', '2026-12-05'];

/**
 * Extremes drawn from a true power law whose gaps decay as C·t^−p, with dates jittered by
 * up to ±60 days and each log gap scaled by up to ±10%: plausible cycle histories.
 */
const cycles = fc
  .record({
    n: fc.double({ min: 4, max: 5, noNaN: true }),
    lnFairNow: fc.double({ min: 10.5, max: 12, noNaN: true }),
    topP: fc.double({ min: 0.4, max: 1, noNaN: true }),
    botP: fc.double({ min: 0.4, max: 1, noNaN: true }),
    firstTopGap: fc.double({ min: 0.9, max: 1.6, noNaN: true }),
    firstBotGap: fc.double({ min: 0.9, max: 1.6, noNaN: true }),
    jitter: fc.array(fc.integer({ min: -60, max: 60 }), { minLength: 9, maxLength: 9 }),
    noise: fc.array(fc.double({ min: -0.1, max: 0.1, noNaN: true }), { minLength: 9, maxLength: 9 }),
  })
  .map(({ n, lnFairNow, topP, botP, firstTopGap, firstBotGap, jitter, noise }) => {
    const lnFair = (t: number) => lnFairNow + n * Math.log(t / 6545);
    const make = (kind: Extreme['kind'], dates: string[], p: number, firstGap: number, offset: number): Extreme[] => {
      const t0 = tOf(parseUtcDate(dates[0]!));
      return dates.map((d, i) => {
        const date = addDays(parseUtcDate(d), jitter[offset + i]!);
        const t = tOf(date);
        const gap = firstGap * (t / t0) ** -p * Math.exp(noise[offset + i]!);
        const price = Math.exp(lnFair(t) + (kind === 'top' ? gap : -gap));
        return { kind, date, price, basis: 'close', status: 'confirmed', source: 'detected' };
      });
    };
    return [...make('top', TOP_DATES, topP, firstTopGap, 0), ...make('bottom', BOTTOM_DATES, botP, firstBotGap, 5)];
  });

const anchors: fc.Arbitrary<Anchor> = fc.oneof(
  fc.constant<Anchor>('latest'),
  fc.constant<Anchor>('ls'),
  fc.double({ min: 0, max: 1, noNaN: true }).map((blend): Anchor => ({ blend })),
);

/** Days from the first cycle out to far beyond 2050. */
const someT = fc.double({ min: 1000, max: 1e7, noNaN: true });

describe('fit properties on plausible cycle histories (≥500 runs each, every anchor)', () => {
  test('the top line never crosses fair', () => {
    fc.assert(fc.property(cycles, anchors, someT, (ex, anchor, t) => {
      const b = bands(fit(ex, { anchor }));
      expect(b.top(t)).toBeGreaterThan(b.fair(t));
    }), RUNS);
  });

  test('the bottom line never crosses fair', () => {
    fc.assert(fc.property(cycles, anchors, someT, (ex, anchor, t) => {
      const b = bands(fit(ex, { anchor }));
      expect(b.bottom(t)).toBeLessThan(b.fair(t));
    }), RUNS);
  });

  test('both bands converge on fair as t grows', () => {
    fc.assert(fc.property(cycles, anchors, someT, (ex, anchor, t) => {
      const b = bands(fit(ex, { anchor }));
      const topGap = (x: number) => Math.log(b.top(x) / b.fair(x));
      const botGap = (x: number) => Math.log(b.fair(x) / b.bottom(x));
      expect(topGap(2 * t)).toBeLessThan(topGap(t));
      expect(botGap(2 * t)).toBeLessThan(botGap(t));
      expect(topGap(1e12)).toBeLessThan(topGap(tOf(parseUtcDate('2026-12-05'))) / 2);
      expect(botGap(1e12)).toBeLessThan(botGap(tOf(parseUtcDate('2026-12-05'))) / 2);
    }), RUNS);
  });

  test('every included top is on or above the top line, and one touches it', () => {
    fc.assert(fc.property(cycles, anchors, (ex, anchor) => {
      const { top } = bands(fit(ex, { anchor }));
      const ratios = ex.filter((e) => e.kind === 'top').map((e) => Math.log(e.price / top(tOf(e.date))));
      for (const r of ratios) expect(r).toBeGreaterThanOrEqual(-1e-9);
      expect(Math.min(...ratios)).toBeLessThan(1e-9);
    }), RUNS);
  });

  test('refitting the same extremes, in any order, gives identical parameters', () => {
    fc.assert(fc.property(cycles, anchors, fc.infiniteStream(fc.nat()), (ex, anchor, keys) => {
      const shuffled = ex.map((e) => [keys.next().value as number, e] as const).sort((a, b) => a[0] - b[0]).map(([, e]) => e);
      expect(fit(shuffled, { anchor })).toEqual(fit(ex, { anchor }));
    }), RUNS);
  });

  test('a fitted parameter set holds every invariant', () => {
    fc.assert(fc.property(cycles, anchors, (ex, anchor) => {
      expect(checkInvariants(fit(ex, { anchor }), ex)).toEqual([]);
    }), RUNS);
  });

  test('anchors: latest passes through the latest low; a blend lies between ls and latest', () => {
    fc.assert(fc.property(cycles, fc.double({ min: 0, max: 1, noNaN: true }), (ex, blend) => {
      const latest = fit(ex, { anchor: 'latest' });
      const ls = fit(ex, { anchor: 'ls' });
      const mid = fit(ex, { anchor: { blend } }).botC;
      const low = ex.filter((e) => e.kind === 'bottom').reduce((a, b) => (b.date > a.date ? b : a));
      expect(Math.abs(Math.log(bands(latest).bottom(tOf(low.date)) / low.price))).toBeLessThan(1e-9);
      expect(mid).toBeGreaterThanOrEqual(Math.min(latest.botC, ls.botC) * (1 - 1e-12));
      expect(mid).toBeLessThanOrEqual(Math.max(latest.botC, ls.botC) * (1 + 1e-12));
      expect(fit(ex, { anchor: { blend: 1 } })).toEqual(latest);
      expect(fit(ex, { anchor: { blend: 0 } })).toEqual(ls);
    }), RUNS);
  });
});

describe('checkInvariants agrees with the lines it describes, for any parameters', () => {
  /**
   * Zero, or at least 0.01 from it: a subnormal like 5e-324 is positive, but exp() rounds its
   * gap away, so a numeric check would see the line touch fair when it mathematically doesn't.
   */
  const signed = (min: number, max: number) =>
    fc.oneof(fc.constant(0), fc.double({ min: 0.01, max, noNaN: true }), fc.double({ min, max: -0.01, noNaN: true }));
  const params: fc.Arbitrary<Params> = fc.record({
    nFair: fc.double({ min: 3, max: 6, noNaN: true }),
    AFair: fc.constant(7.17e-13),
    topP: signed(-0.5, 1.5),
    topC: signed(-50, 200),
    botP: signed(-0.5, 1.5),
    botC: signed(-50, 200),
  });
  const sampleT = [1, 10, 1e3, 6545, 1e5, 1e7];

  test('a crossing is reported exactly when a line meets or passes fair', () => {
    fc.assert(fc.property(params, (p) => {
      const b = bands(p);
      const kinds = checkInvariants(p, []).map((v) => v.kind);
      expect(kinds.includes('top-crosses-fair')).toBe(sampleT.some((t) => b.top(t) <= b.fair(t)));
      expect(kinds.includes('bottom-crosses-fair')).toBe(sampleT.some((t) => b.bottom(t) >= b.fair(t)));
    }), RUNS);
  });

  test('divergence is reported exactly when a gap term stops shrinking', () => {
    fc.assert(fc.property(params, (p) => {
      const kinds = checkInvariants(p, []).map((v) => v.kind);
      expect(kinds.includes('top-diverges')).toBe(!(1e7 ** -p.topP < 1e3 ** -p.topP));
      expect(kinds.includes('bottom-diverges')).toBe(!(1e7 ** -p.botP < 1e3 ** -p.botP));
    }), RUNS);
  });
});

test('generated dates stay inside the model range', () => {
  fc.assert(fc.property(cycles, (ex) => ex.every((e) => dateOf(tOf(e.date)) === e.date && tOf(e.date) > 1000)), { numRuns: 100 });
});
