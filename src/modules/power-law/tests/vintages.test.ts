import { expect, test } from 'vitest';
import { parseUtcDate as d } from '../../../lib/time.ts';
import prototype from '../config/prototype.json' with { type: 'json' };
import type { Params } from '../model/types.ts';
import { sameModel, vintageOn, type Vintage } from '../model/vintages.ts';

const params = prototype.params as Params;
const v = (asOf: string, botC = params.botC): Vintage => ({ asOf: d(asOf), kind: 'live', anchor: 'latest', params: { ...params, botC }, extremes: [] });
const stored = [v('2020-01-10'), v('2020-03-01', 1), v('2021-07-04', 2)];

test('vintageOn returns the latest vintage dated on or before the day', () => {
  expect(vintageOn(stored, d('2020-01-09'))).toBeUndefined();
  expect(vintageOn(stored, d('2020-01-10'))).toBe(stored[0]);
  expect(vintageOn(stored, d('2020-02-29'))).toBe(stored[0]);
  expect(vintageOn(stored, d('2020-03-01'))).toBe(stored[1]);
  expect(vintageOn(stored, d('2030-01-01'))).toBe(stored[2]);
});

test('sameModel ignores asOf and kind, and compares anchor, params and extremes', () => {
  expect(sameModel(v('2020-01-10'), { ...v('2024-05-05'), kind: 'reconstructed' })).toBe(true);
  expect(sameModel(v('2020-01-10'), v('2020-01-10', 1))).toBe(false);
  expect(sameModel(v('2020-01-10'), { ...v('2020-01-10'), anchor: 'ls' })).toBe(false);
});
