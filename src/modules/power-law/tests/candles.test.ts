import { describe, expect, test } from 'vitest';
import { dateOf, parseUtcDate, tOf } from '../../../lib/time.ts';
import { aggregate, isUp, slotOf, type ChartCandle } from '../ui/candles.ts';

const t = (d: string) => tOf(parseUtcDate(d));
const day = (d: string, o: number, h: number, l: number, c: number, partial = false): ChartCandle => ({ t: t(d), o, h, l, c, partial });

describe('slotOf', () => {
  test('weeks run Monday to Sunday, UTC; months are calendar months', () => {
    // 2026-12-07 is a Monday, 2026-12-13 a Sunday.
    for (const d of ['2026-12-07', '2026-12-10', '2026-12-13']) expect(slotOf(t(d), 'week')).toEqual([t('2026-12-07'), 7]);
    expect(slotOf(t('2026-12-14'), 'week')[0]).toBe(t('2026-12-14'));
    expect(slotOf(t('2009-01-03'), 'week')[0]).toBe(t('2008-12-29'));
    expect(slotOf(t('2024-02-29'), 'month')).toEqual([t('2024-02-01'), 29]);
    expect(slotOf(t('2026-12-31'), 'month')).toEqual([t('2026-12-01'), 31]);
    expect(slotOf(t('2026-12-31'), 'day')).toEqual([t('2026-12-31'), 1]);
  });
});

describe('aggregate', () => {
  const week = [
    day('2026-11-30', 100, 110, 95, 105),
    day('2026-12-01', 105, 120, 104, 118),
    day('2026-12-02', 118, 119, 90, 92),
    day('2026-12-03', 92, 100, 91, 99),
    day('2026-12-04', 99, 101, 97, 100),
    day('2026-12-05', 100, 102, 98, 101),
    day('2026-12-06', 101, 103, 99, 96),
    day('2026-12-07', 96, 97, 93, 94, true),
  ];

  test('a week opens with its first day, closes with its last and spans the extremes between', () => {
    const [first, second] = aggregate(week, 'week');
    expect(first).toEqual({ t: t('2026-11-30'), days: 7, o: 100, h: 120, l: 90, c: 96, partial: false });
    expect(dateOf(second!.t)).toBe('2026-12-07');
  });

  test('a slot is partial while a day in it is trading or its last day has not come yet', () => {
    const [, current] = aggregate(week, 'week');
    expect(current).toMatchObject({ o: 96, c: 94, partial: true });
    const done = aggregate(week.slice(0, 7), 'week');
    expect(done.map((b) => b.partial)).toEqual([false]);
    // December is not over on 2026-12-07, so its month is partial; November ended with the 30th.
    expect(aggregate(week, 'month').map((b) => [dateOf(b.t), b.partial])).toEqual([['2026-11-01', false], ['2026-12-01', true]]);
  });

  test('days are unchanged apart from their slot length', () => {
    expect(aggregate(week, 'day')).toEqual(week.map((k) => ({ ...k, days: 1 })));
  });

  test('input order does not matter', () => {
    expect(aggregate([...week].reverse(), 'week')).toEqual(aggregate(week, 'week'));
  });
});

test('up means the close is at or above the open', () => {
  expect(isUp({ o: 1, c: 2 })).toBe(true);
  expect(isUp({ o: 2, c: 2 })).toBe(true);
  expect(isUp({ o: 2, c: 1 })).toBe(false);
});
