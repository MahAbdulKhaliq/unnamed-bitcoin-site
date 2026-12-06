import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { BtcUsdDaily } from '../data/types.ts';
import { parseUtcDate, tOf } from '../time.ts';
import { bootstrap } from './bootstrap.ts';
import { ols } from './ols.ts';
import { quantile, quantileRegression } from './quantile.ts';
import { randomInt, seededRng } from './rng.ts';

describe('ols', () => {
  test('matches a hand-computed fit', () => {
    // mean x 2.5, mean y 3.75, Sxy 3.5, Sxx 5 → slope 0.7, intercept 3.75 − 0.7·2.5 = 2
    const { slope, intercept } = ols([1, 2, 3, 4], [2, 4, 5, 4]);
    expect(slope).toBeCloseTo(0.7, 15);
    expect(intercept).toBeCloseTo(2, 15);
  });

  test('two points give the line through both', () => {
    expect(ols([1, 3], [5, 1])).toEqual({ slope: -2, intercept: 7 });
  });
});

describe('quantile (linear interpolation between order statistics)', () => {
  test('interpolates and ignores input order', () => {
    expect(quantile([4, 1, 3, 2], 0.5)).toBe(2.5);
    expect(quantile([4, 1, 3, 2], 0.95)).toBeCloseTo(3.85, 12);
    expect(quantile([4, 1, 3, 2], 0)).toBe(1);
    expect(quantile([4, 1, 3, 2], 1)).toBe(4);
  });
});

describe('quantileRegression', () => {
  test('recovers an exact line at any quantile', () => {
    const x = [1, 2, 3, 4, 5, 6];
    const y = x.map((v) => 2 + 3 * v);
    for (const tau of [0.05, 0.5, 0.95]) {
      const { slope, intercept } = quantileRegression(x, y, tau);
      expect(slope).toBeCloseTo(3, 9);
      expect(intercept).toBeCloseTo(2, 9);
    }
  });

  test('reproduces RESEARCH §5: q95 slope of ln close on ln t, 2013-01-01…2026-12-05, is 4.453', () => {
    const file = JSON.parse(readFileSync(new URL('../../../data/prices/btc-usd.json', import.meta.url), 'utf8')) as BtcUsdDaily;
    const rows = file.rows.filter(([d]) => d >= '2013-01-01' && d <= '2026-12-05');
    const x = rows.map(([d]) => Math.log(tOf(parseUtcDate(d))));
    const y = rows.map(([, close]) => Math.log(close));
    expect(Math.abs(quantileRegression(x, y, 0.95).slope - 4.453)).toBeLessThan(0.001);
  });
});

describe('seededRng', () => {
  const take = (seed: number, n: number) => {
    const rng = seededRng(seed);
    return Array.from({ length: n }, () => rng());
  };

  test('the same seed gives the same sequence', () => expect(take(42, 50)).toEqual(take(42, 50)));
  test('different seeds give different sequences, using every bit of the seed', () => {
    expect(take(42, 5)).not.toEqual(take(43, 5));
    expect(take(1, 5)).not.toEqual(take(257, 5));
    expect(take(1, 5)).not.toEqual(take(1 + 2 ** 16, 5));
    expect(take(1, 5)).not.toEqual(take(1 + 2 ** 31, 5));
  });

  test('roughly uniform: each tenth of [0, 1) gets 8–12% of 10,000 draws', () => {
    const counts = Array<number>(10).fill(0);
    for (const v of take(3, 10_000)) counts[Math.floor(v * 10)]!++;
    for (const c of counts) {
      expect(c).toBeGreaterThan(800);
      expect(c).toBeLessThan(1200);
    }
  });
  test('values lie in [0, 1)', () => {
    for (const v of take(7, 10_000)) expect(v >= 0 && v < 1).toBe(true);
  });
  test('randomInt covers 0…n−1 and nothing else', () => {
    const rng = seededRng(1);
    const seen = new Set(Array.from({ length: 1000 }, () => randomInt(rng, 4)));
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('bootstrap (resample whole groups with replacement)', () => {
  const cycles = ['2013', '2017', '2021', '2025'];

  test('each draw has as many groups as the input, all taken from it', () => {
    const draws = bootstrap(cycles, 200, seededRng(5), (sample) => sample);
    expect(draws).toHaveLength(200);
    for (const s of draws) {
      expect(s).toHaveLength(4);
      for (const g of s) expect(cycles).toContain(g);
    }
    expect(draws.some((s) => new Set(s).size < 4)).toBe(true);
  });

  test('every group is drawn about equally often', () => {
    const counts = new Map<string, number>();
    for (const s of bootstrap(cycles, 2500, seededRng(11), (sample) => sample)) for (const g of s) counts.set(g, (counts.get(g) ?? 0) + 1);
    // 10,000 picks over 4 groups: 2,500 each expected
    for (const g of cycles) expect(Math.abs((counts.get(g) ?? 0) - 2500)).toBeLessThan(200);
  });

  test('is deterministic for a seed', () => {
    const run = () => bootstrap(cycles, 50, seededRng(9), (sample) => sample.join());
    expect(run()).toEqual(run());
  });
});
