import { describe, expect, test } from 'vitest';
import { ols } from './ols.ts';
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
