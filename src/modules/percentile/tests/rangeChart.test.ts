import { describe, expect, test } from 'vitest';
import { logTicks } from '../../../lib/chart/logTicks.ts';
import { rangeChart } from '../ui/rangeChart.ts';

const rows = [
  { label: 'A', bands: [1, 10, 100, 1000, 10000] },
  { label: 'B', bands: [100, 200, 500, 1000, 2000] },
];

describe('rangeChart', () => {
  const c = rangeChart(rows, { latest: 1000, pad: 0 });

  test('maps values to percent of the track on a log scale', () => {
    // The domain is 1 to 10,000 (4 decades), so each decade is 25%.
    expect(c.x(1)).toBeCloseTo(0);
    expect(c.x(100)).toBeCloseTo(50);
    expect(c.x(10000)).toBeCloseTo(100);
  });

  test('one row per input, in order, with every band placed', () => {
    expect(c.rows.map((r) => r.label)).toEqual(['A', 'B']);
    const a = c.rows[0]!;
    [a.p5, a.p25, a.p50, a.p75, a.p95].forEach((v, i) => expect(v).toBeCloseTo(i * 25));
    expect(c.rows[1]!.p50).toBeCloseTo(c.x(500));
  });

  test('the latest value and an optional reference get their own x', () => {
    expect(c.latest).toBeCloseTo(75);
    expect(c.reference).toBeUndefined();
    expect(rangeChart(rows, { latest: 1000, reference: 100, pad: 0 }).reference).toBeCloseTo(50);
  });

  test('the domain widens to take in the latest value and the reference, padded on both sides', () => {
    const wide = rangeChart(rows, { latest: 100000, reference: 0.1, pad: 0.05 });
    expect(wide.x(0.1)).toBeGreaterThan(0);
    expect(wide.x(100000)).toBeLessThan(100);
  });
});

describe('logTicks', () => {
  test('1, 2, 5 steps when they fit, powers of ten when they would crowd', () => {
    expect(logTicks(0.04, 4)).toEqual([0.05, 0.1, 0.2, 0.5, 1, 2]);
    expect(logTicks(0.05, 150000)).toEqual([0.1, 1, 10, 100, 1000, 10000, 100000]);
  });
});
