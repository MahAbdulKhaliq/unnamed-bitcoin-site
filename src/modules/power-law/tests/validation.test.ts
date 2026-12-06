import { expect, test } from 'vitest';
import { parseUtcDate } from '../../../lib/time.ts';
import fixture from '../../../../tests/fixtures/prototype-2026-12-05.json' with { type: 'json' };
import type { Extreme } from '../model/types.ts';
import { validate } from '../model/validation.ts';

const extremes = fixture.extremes as Extreme[];
const halvings = ['2012-11-28', '2016-07-09', '2020-05-11', '2024-04-20'].map(parseUtcDate);
const report = validate(extremes, halvings);
const pct = (logError: number) => Math.round((Math.exp(logError) - 1) * 1000) / 10;

test('walk-forward bottom errors reproduce RESEARCH §4', () => {
  const wf = report.bottom.walkForward;
  expect(wf.skipped).toEqual([
    { cycle: 1, reason: 'fewer than 2 tops and 2 bottoms to fit' },
    { cycle: 2, reason: 'fewer than 2 tops and 2 bottoms to fit' },
  ]);
  expect(wf.folds.map((f) => [f.date, pct(f.logError.latest), pct(f.logError.ls), pct(f.logError['blend-0.5'])])).toEqual([
    ['2022-11-09', -23, -23, -23],
    ['2026-12-05', -32.5, -35.4, -34],
  ]);
  expect(Math.round(wf.folds[1]!.line.latest)).toBe(60423);
  expect(wf.summary.latest.meanAbsLogError).toBeCloseTo(0.327, 3);
  expect(wf.summary.ls.meanAbsLogError).toBeCloseTo(0.349, 3);
  expect(wf.summary['blend-0.5'].meanAbsLogError).toBeCloseTo(0.338, 3);
});

test('leave-one-cycle-out bottom and top errors reproduce RESEARCH §4', () => {
  const loco = report.bottom.leaveOneCycleOut;
  expect(loco.folds.map((f) => pct(f.logError.latest))).toEqual([-40.7, 56.2, 35.2, -34.2]);
  expect(loco.folds.map((f) => pct(f.logError.ls))).toEqual([-46.7, 28.1, 22.3, -37.7]);
  expect(loco.summary.latest.meanAbsLogError).toBeCloseTo(0.422, 3);
  expect(loco.summary.ls.meanAbsLogError).toBeCloseTo(0.388, 3);
  expect(loco.summary['blend-0.5'].rmse).toBeCloseTo(0.422, 3);
  expect(report.top.leaveOneCycleOut.folds.map((f) => pct(f.logError))).toEqual([-73.5, 117.5, 76.8, 57.2, -43.9]);
});

test('walk-forward top errors use only earlier cycles', () => {
  const wf = report.top.walkForward;
  expect(wf.skipped.map((s) => s.cycle)).toEqual([1, 2]);
  expect(wf.folds.map((f) => f.date)).toEqual(['2021-04-13', '2021-11-08', '2025-10-06']);
});

test('date errors: halving + mean offset of the training cycles', () => {
  const wf = report.dates.walkForward;
  // Cycle 2 top is predicted from cycle 1 alone: 2012-11-28 → 2013-12-04 is 371 days.
  expect(wf.folds.find((f) => f.cycle === 2 && f.kind === 'top')).toMatchObject({ predicted: '2017-07-15', actual: '2017-12-16', errorDays: 154, inRange: false });
  expect(wf.skipped).toEqual([
    { cycle: 1, reason: 'no confirmed top in the training cycles' },
    { cycle: 1, reason: 'no confirmed bottom in the training cycles' },
  ]);
  // The provisional 2026 low is scored but never trains an offset.
  expect(report.dates.leaveOneCycleOut.folds.find((f) => f.cycle === 4 && f.kind === 'bottom')).toMatchObject({ status: 'provisional', actual: '2026-12-05' });
  expect(report.dates.leaveOneCycleOut.summary.top.n).toBe(4);
});
