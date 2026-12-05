import { describe, expect, test } from 'vitest';
import { GENESIS, addDays, dateOf, parseUtcDate, tOf, utcToday } from './time.ts';

const d = parseUtcDate;

describe('t = days since the genesis block date (2009-01-03 UTC)', () => {
  test('genesis is day 0', () => expect(tOf(GENESIS)).toBe(0));
  test('2026-12-05 is day 6545 (prototype reference date)', () => expect(tOf(d('2026-12-05'))).toBe(6545));
  test('projected top 2029-09-02 is day 7547', () => expect(tOf(d('2029-09-02'))).toBe(7547));
  test('dateOf inverts tOf', () => {
    expect(dateOf(6545)).toBe('2026-12-05');
    expect(dateOf(7877)).toBe('2030-07-29');
  });
});

describe('calendar arithmetic in UTC', () => {
  test('crosses a leap day', () => expect(addDays(d('2024-02-28'), 1)).toBe('2024-02-29'));
  test('crosses a year end backwards', () => expect(addDays(d('2025-01-01'), -1)).toBe('2024-12-31'));
});

describe('utcToday ignores the local time zone', () => {
  test('last second of a UTC day', () => expect(utcToday(new Date('2026-12-05T23:59:59Z'))).toBe('2026-12-05'));
  test('first second of the next UTC day', () => expect(utcToday(new Date('2026-12-06T00:00:00Z'))).toBe('2026-12-06'));
});

describe('parseUtcDate is the boundary for date strings', () => {
  test.each(['2026-02-30', '2026-1-5', '2026-12-05T00:00:00Z', '', 'yesterday'])('rejects %j', (s) => {
    expect(() => parseUtcDate(s)).toThrow(RangeError);
  });
  test('accepts a real date', () => expect(parseUtcDate('2024-02-29')).toBe('2024-02-29'));
});
