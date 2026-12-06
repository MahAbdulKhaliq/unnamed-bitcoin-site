import { describe, expect, test } from 'vitest';
import type { PriceRow } from '../../../lib/data/types.ts';
import { parseUtcDate, tOf } from '../../../lib/time.ts';
import { byEra, percentileReport, position } from '../model/percentile.ts';

const d = parseUtcDate;
const row = (date: string, close: number): PriceRow => [date, close, null, 'cm'];

describe('position', () => {
  test('counts below, equal and above, the latest day itself counting as equal', () => {
    expect(position([1, 2, 3, 3, 5, 8], 3)).toEqual({ n: 6, below: 2, equal: 2, above: 2 });
    expect(position([4], 4)).toEqual({ n: 1, below: 0, equal: 1, above: 0 });
  });
});

describe('byEra', () => {
  const dates = ['2010-07-18', '2011-01-01', '2012-11-27', '2012-11-28', '2014-01-01', '2016-07-09', '2016-07-10'].map(d);
  const values = [1, 2, 3, 10, 20, 30, 40];
  const halvings = ['2012-11-28', '2016-07-09'].map(d);
  const { all, eras } = byEra(dates, values, halvings, 20);

  test('splits at each halving, the halving day opening the new era', () => {
    expect(eras.map((e) => [e.label, e.from, e.to])).toEqual([
      ['2010–2012', '2010-07-18', '2012-11-27'],
      ['2012–2016', '2012-11-28', '2014-01-01'],
      ['2016–now', '2016-07-09', '2016-07-10'],
    ]);
  });

  test('places the latest value in every era and overall', () => {
    expect(eras.map((e) => e.position)).toEqual([
      { n: 3, below: 3, equal: 0, above: 0 },
      { n: 2, below: 1, equal: 1, above: 0 },
      { n: 2, below: 0, equal: 0, above: 2 },
    ]);
    expect(all.position).toEqual({ n: 7, below: 4, equal: 1, above: 2 });
  });

  test('bands are p5, p25, p50, p75, p95, interpolated', () => {
    expect(eras[0]!.bands).toEqual([1.1, 1.5, 2, 2.5, 2.9]);
    expect(all.bands[2]).toBe(10);
  });

  test('an era with no days is left out', () => {
    expect(byEra([d('2020-01-01')], [5], [d('2012-11-28'), d('2016-07-09')], 5).eras.map((e) => e.label)).toEqual(['2016–now']);
  });
});

describe('percentileReport', () => {
  // Fair doubles every 1,000 days from 1 at t = 0, so the ratios are easy to check by hand.
  const fair = (t: number) => 2 ** (t / 1000);
  const prices = [row('2012-01-01', 4), row('2014-01-01', 8), row('2016-01-01', 6)];
  const r = percentileReport(prices, [d('2012-11-28')], fair);

  test('reports the latest close, fair and their ratio', () => {
    const t = tOf(d('2016-01-01'));
    expect(r.latest).toEqual({ date: '2016-01-01', close: 6, fair: fair(t), ratio: 6 / fair(t) });
  });

  test('ranks the latest close and its ratio to fair separately', () => {
    expect(r.close.all.position).toEqual({ n: 3, below: 1, equal: 1, above: 1 });
    const ratios = prices.map((p) => p[1] / fair(tOf(d(p[0]))));
    expect(r.toFair.all.position.below).toBe(ratios.filter((x) => x < ratios[2]!).length);
    expect(r.toFair.eras.map((e) => e.label)).toEqual(['2012–2012', '2012–now']);
  });
});
