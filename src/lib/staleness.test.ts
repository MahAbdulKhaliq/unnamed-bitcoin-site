import { expect, test } from 'vitest';
import { dataAgeDays, isStale } from './staleness.ts';
import { parseUtcDate } from './time.ts';

const last = parseUtcDate('2026-12-05');

test('age counts UTC days from the last close to today', () => {
  expect(dataAgeDays(last, new Date('2026-12-06T01:30:00Z'))).toBe(1);
  expect(dataAgeDays(last, new Date('2026-12-06T23:59:59Z'))).toBe(1);
  expect(dataAgeDays(last, new Date('2026-12-07T00:00:00Z'))).toBe(2);
});

test('stale only past 3 days, judged in UTC whatever the local clock', () => {
  expect(isStale(last, new Date('2026-12-08T23:59:59Z'))).toBe(false);
  expect(isStale(last, new Date('2026-12-09T00:00:00Z'))).toBe(true);
  expect(isStale(last, new Date('2026-12-08T20:00:00-05:00'))).toBe(true); // 01:00 UTC on 12-09
});
