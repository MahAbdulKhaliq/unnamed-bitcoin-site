import { describe, expect, test } from 'vitest';
import { dateOf, parseUtcDate, tOf } from '../time.ts';
import { nearestIndex } from './dateTooltip.ts';
import { formatDate, formatPrice, formatPriceTick } from './format.ts';
import { logTicks } from './logTicks.ts';
import { MOBILE_BREAKPOINT, TINY_BREAKPOINT, X_MAX, X_MIN, tickLabel, tickLabels, ticksFor, yearTicks } from './yearTicks.ts';

const years = (ts: number[]) => ts.map((t) => Number(dateOf(t).slice(0, 4)));

test('16 year ticks on a wide chart, 7 below 1000 px, 5 below 380 px, each on 1 January', () => {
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
  // Extreme typed settings stretch the axis far past real prices: labels stay short and never throw.
  expect(formatPriceTick(1e-6)).toBe('$0.000001');
  expect(formatPriceTick(1e-7)).toBe('$1e-7');
  expect(formatPriceTick(1e-300)).toBe('$1e-300');
  expect(formatPriceTick(1e20)).toBe('$1e+20');
  expect(formatPrice(1.234e40)).toBe('$1.23e+40');
  expect(formatPrice(Infinity)).toBe('n/a');
  expect(formatPrice(NaN)).toBe('n/a');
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

describe('ticksFor', () => {
  const t = (d: string) => tOf(parseUtcDate(d));
  const labels = tickLabels;
  /** Label boxes on a log axis, using the same estimate the thinning uses, must never come within the gap. */
  const clear = (ts: number[], min: number, max: number, plot: number) => {
    const px = (v: number) => ((Math.log(v) - Math.log(min)) / (Math.log(max) - Math.log(min))) * plot;
    const ls = labels(ts);
    for (let i = 1; i < ts.length; i++) {
      const a = px(ts[i - 1]!) + (ls[i - 1]!.length * 7) / 2;
      const b = px(ts[i]!) - (ls[i]!.length * 7) / 2;
      expect(b - a).toBeGreaterThanOrEqual(12);
    }
  };

  test('the full axis keeps the fixed year lists', () => {
    expect(ticksFor(X_MIN, X_MAX, 1200)).toEqual(yearTicks(1200));
    expect(ticksFor(X_MIN, X_MAX, 375)).toEqual(yearTicks(375));
  });

  test('a multi-year zoom gives 1 January ticks inside the range, clear of each other', () => {
    const [min, max] = [t('2019-06-01'), t('2024-06-01')];
    const ts = ticksFor(min, max, 1200);
    expect(labels(ts)).toEqual(['2020', '2021', '2022', '2023', '2024']);
    const narrow = ticksFor(min, max, 375);
    expect(narrow.length).toBeGreaterThanOrEqual(3);
    clear(narrow, min, max, 375 - 72);
  });

  test('under about 2 years it switches to the 1st of each month, with the year on 1 January', () => {
    const [min, max] = [t('2023-10-15'), t('2024-05-20')];
    const ts = ticksFor(min, max, 1200);
    expect(ts.map((v) => dateOf(v).slice(8))).toEqual(Array(ts.length).fill('01'));
    expect(labels(ts)).toContain('Jan 2024');
    expect(labels(ts)).toContain('Dec');
    expect(labels(ts)[0]).toMatch(/^[A-Z][a-z]{2} 2023$/);
    // Two years on a phone: no 1 January in view still names the year on the first tick.
    const phone = ticksFor(t('2025-01-10'), t('2026-12-20'), 375);
    expect(labels(phone)[0]).toMatch(/ 2025$/);
    clear(ticksFor(min, max, 320), min, max, 320 - 72);
  });

  test('under about 2 months it shows days, with month names on the 1st', () => {
    const [min, max] = [t('2024-02-20'), t('2024-03-25')];
    const ts = ticksFor(min, max, 1200);
    expect(ts.length).toBeGreaterThanOrEqual(10);
    expect(labels(ts).some((l) => /^Mar \d+$/.test(l))).toBe(true);
    expect(labels(ts)[0]).toMatch(/^Feb \d+, 2024$/);
    // A month change with the 1st thinned out still names the new month.
    expect(tickLabel(t('2026-12-03'), t('2026-11-29'), 'day')).toBe('Dec 3');
    expect(tickLabel(t('2026-11-25'), t('2026-11-23'), 'day')).toBe('25');
    for (const v of ts) expect(v).toBeGreaterThanOrEqual(min);
    clear(ticksFor(min, max, 320), min, max, 320 - 72);
  });

  test('a day axis starting on 1 January names the month and year', () => {
    expect(labels(ticksFor(t('2026-12-31'), t('2027-01-20'), 1280))[0]).toBe('Jan 1, 2027');
  });

  test('a year change is marked even when its 1 January is thinned out', () => {
    const months = labels(ticksFor(t('2025-03-15'), t('2027-01-10'), 375));
    expect(months.filter((l) => / 20\d\d$/.test(l)).length).toBeGreaterThanOrEqual(2);
    const days = labels(ticksFor(t('2026-12-20'), t('2027-01-25'), 375));
    expect(days.some((l) => l.endsWith(', 2027'))).toBe(true);
  });

  test('every zoomed axis names a month and the year of each tick, and labels never touch', () => {
    const start = t('2012-01-01');
    for (let i = 0; i < 400; i++) {
      // Deterministic spread of starts and widths from 30 days to about 3 years, at three chart widths.
      const min = start + ((i * 7919) % 5000);
      const max = min + 30 + ((i * 104729) % 1100);
      for (const w of [320, 375, 1280]) {
        const ts = ticksFor(min, max, w);
        const ls = labels(ts);
        if (ls.every((l) => /^\d{4}$/.test(l))) continue;
        expect(ls[0], `${dateOf(min)}..${dateOf(max)} @${w}`).toMatch(/[A-Z][a-z]{2}.* \d{4}$/);
        for (let k = 1; k < ts.length; k++) {
          if (dateOf(ts[k]!).slice(0, 4) !== dateOf(ts[k - 1]!).slice(0, 4)) expect(ls[k]).toMatch(/\d{4}$/);
        }
        clear(ts, min, max, w - 72);
      }
    }
  });
});

describe('logTicks', () => {
  test('narrow ranges fall back to evenly stepped round values, never fewer than 3', () => {
    expect(logTicks(42000, 44100, 7)).toEqual([42000, 42500, 43000, 43500, 44000]);
    expect(logTicks(30000, 70000, 7)).toEqual([30000, 40000, 50000, 60000, 70000]);
    for (const [lo, hi] of [[0.05, 0.0525], [9e4, 1.1e5], [1234, 5678]] as const) expect(logTicks(lo, hi, 7).length).toBeGreaterThanOrEqual(3);
  });
});
