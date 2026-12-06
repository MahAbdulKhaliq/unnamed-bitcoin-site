import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseUtcDate } from '../../../lib/time.ts';
import fixture from '../../../../tests/fixtures/prototype-2026-12-05.json' with { type: 'json' };
import { bootstrapBands, type BootstrapReport } from '../model/bootstrap.ts';
import type { Extreme } from '../model/types.ts';

const extremes = fixture.extremes as Extreme[];
const halvings = ['2012-11-28', '2016-07-09', '2020-05-11', '2024-04-20'].map(parseUtcDate);
const dates = ['2029-09-02', '2030-07-29'].map(parseUtcDate);
const report = bootstrapBands(extremes, halvings, { draws: 20_000, seed: 20261205, dates });
const [top2029, bottom2030] = [report.points[0]!, report.points[1]!];

test('the 2029-09-02 top p50 is within 1% of RESEARCH §5 ($303k)', () => {
  expect(top2029.top[1] / 303_000 - 1).toBeLessThan(0.01);
  expect(top2029.top[1] / 303_000 - 1).toBeGreaterThan(-0.01);
});

test('the bands bracket the median and roughly match RESEARCH §5', () => {
  for (const p of report.points) {
    for (const line of [p.fair, p.top, p.bottom]) {
      expect(line[0]).toBeLessThanOrEqual(line[1]);
      expect(line[1]).toBeLessThanOrEqual(line[2]);
    }
  }
  // RESEARCH §5, cycle bootstrap: top $203k / $303k / $1.17M; bottom $79k / $102k / $257k (a different RNG, so loose bounds).
  expect(top2029.top[0]).toBeGreaterThan(180_000);
  expect(top2029.top[2]).toBeGreaterThan(900_000);
  expect(bottom2030.bottom[1] / 102_000 - 1).toBeLessThan(0.03);
  expect(report.params!.nFair[1]).toBeCloseTo(4.47, 1);
});

test('unusable draws are counted, about 1.7% as in RESEARCH §5 (339 of 20k)', () => {
  expect(report.draws.total).toBe(20_000);
  expect(report.draws.invalidShare).toBeGreaterThan(0.01);
  expect(report.draws.invalidShare).toBeLessThan(0.025);
  expect(report.draws.divergent).toBeGreaterThanOrEqual(0);
});

test('the same seed gives the same report, and another seed a different one', () => {
  const again = bootstrapBands(extremes, halvings, { draws: 2000, seed: 7, dates });
  expect(bootstrapBands(extremes, halvings, { draws: 2000, seed: 7, dates })).toEqual(again);
  expect(bootstrapBands(extremes, halvings, { draws: 2000, seed: 8, dates })).not.toEqual(again);
});

test('no fittable draw gives null bands instead of throwing', () => {
  const none = bootstrapBands([], halvings, { draws: 100, seed: 1, dates });
  expect(none).toMatchObject({ params: null, points: [], draws: { total: 100, invalid: 100, invalidShare: 1 } });
  expect(bootstrapBands(extremes, halvings, { draws: 0, seed: 1, dates }).draws).toMatchObject({ invalidShare: null, divergentShare: null });
});

test('the committed bootstrap.json shows the 2029-09-02 top p50 within 1% of RESEARCH §5', () => {
  const file = JSON.parse(readFileSync(new URL('../../../../data/modules/power-law/bootstrap.json', import.meta.url), 'utf8')) as BootstrapReport;
  const point = file.points.find((p) => p.date === '2029-09-02')!;
  expect(Math.abs(point.top[1] / 303_000 - 1)).toBeLessThan(0.01);
});
