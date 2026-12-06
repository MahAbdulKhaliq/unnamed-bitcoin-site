import { expect, test } from 'vitest';
import { dateOf } from '../time.ts';
import { nearestIndex } from './dateTooltip.ts';
import { formatDate, formatPrice, formatPriceTick } from './format.ts';
import { MOBILE_BREAKPOINT, TINY_BREAKPOINT, yearTicks } from './yearTicks.ts';

const years = (ts: number[]) => ts.map((t) => Number(dateOf(t).slice(0, 4)));

test('16 year ticks on a wide chart, 7 below 960 px, 5 below 350 px, each on 1 January', () => {
  expect(years(yearTicks(1200))).toEqual([2011, 2012, 2013, 2014, 2015, 2017, 2019, 2021, 2023, 2025, 2028, 2031, 2035, 2040, 2045, 2050]);
  expect(years(yearTicks(MOBILE_BREAKPOINT - 1))).toEqual([2011, 2013, 2016, 2020, 2026, 2035, 2050]);
  expect(yearTicks(MOBILE_BREAKPOINT)).toHaveLength(16);
  expect(years(yearTicks(TINY_BREAKPOINT - 1))).toEqual([2011, 2014, 2018, 2025, 2040]);
  expect(yearTicks(TINY_BREAKPOINT)).toHaveLength(7);
  for (const t of [...yearTicks(1200), ...yearTicks(400), ...yearTicks(300)]) expect(dateOf(t).slice(5)).toBe('01-01');
});

test('prices: 2 decimals below $100, 1 below $1,000, whole dollars with commas above', () => {
  expect(formatPrice(0.0612)).toBe('$0.06');
  expect(formatPrice(99.994)).toBe('$99.99');
  expect(formatPrice(100)).toBe('$100.0');
  expect(formatPrice(999.94)).toBe('$999.9');
  expect(formatPrice(1000)).toBe('$1,000');
  expect(formatPrice(107774.4)).toBe('$107,774');
});

test('price axis labels only powers of ten', () => {
  expect(formatPriceTick(0.01)).toBe('$0.01');
  expect(formatPriceTick(1)).toBe('$1');
  expect(formatPriceTick(1_000_000)).toBe('$1,000,000');
  expect(formatPriceTick(2000)).toBeNull();
  expect(formatPriceTick(50)).toBeNull();
});

test('dates read as UTC calendar days', () => {
  expect(formatDate(3269)).toBe('Dec 16, 2017');
});

test('nearestIndex snaps to the closest sorted value in log distance', () => {
  const ts = [100, 200, 400];
  expect(nearestIndex(ts, 50)).toBe(0);
  expect(nearestIndex(ts, 141)).toBe(0); // sqrt(100·200) ≈ 141.4: still nearer 100 in log terms
  expect(nearestIndex(ts, 142)).toBe(1);
  expect(nearestIndex(ts, 1000)).toBe(2);
  expect(nearestIndex([7], 3)).toBe(0);
});
