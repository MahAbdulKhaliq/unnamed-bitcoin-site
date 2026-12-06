import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { BtcOhlcDaily, OhlcRow } from '../../src/lib/data/types.ts';
import { addDays, parseUtcDate, type UtcDate } from '../../src/lib/time.ts';
import type { DailyQuote } from '../sources/bitstamp.ts';
import { sha256 } from '../json-file.ts';
import { BITSTAMP_START, mergeOhlc, OHLC_SOURCE, updateOhlc, updateOhlcOrKeep } from './update-ohlc.ts';
import { checkOhlc } from './validate.ts';

const d = parseUtcDate;
const q = (date: string, close: number): DailyQuote => ({ date: d(date), open: close * 0.98, high: close * 1.02, low: close * 0.97, close });
/** Candles for every day from `from` up to (not including) `to`, with a close of 10 plus the day number. */
const days = (from: UtcDate, to: UtcDate) => {
  const out: DailyQuote[] = [];
  for (let day = from, i = 0; day < to; day = addDays(day, 1), i++) out.push(q(day, 10 + i));
  return out;
};

describe('mergeOhlc', () => {
  test('fresh candles replace stored ones by date and the result is in date order', () => {
    const stored: OhlcRow[] = [['2026-12-03', 1, 2, 0.5, 1.5], ['2026-12-04', 1.5, 3, 1, 2]];
    expect(mergeOhlc(stored, [q('2026-12-05', 100), q('2026-12-04', 50)])).toEqual([
      ['2026-12-03', 1, 2, 0.5, 1.5],
      ['2026-12-04', 49, 51, 48.5, 50],
      ['2026-12-05', 98, 102, 97, 100],
    ]);
  });
});

describe('updateOhlc', () => {
  let dir: string;
  let path: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ohlc-'));
    path = join(dir, 'btc-ohlc.json');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const read = () => JSON.parse(readFileSync(path, 'utf8')) as BtcOhlcDaily;
  const today = d('2011-10-01');

  test('a first run fetches from the first candle, later runs the last 30 days; the same data writes nothing', async () => {
    const asked: UtcDate[] = [];
    const bitstamp = async (from: UtcDate, to: UtcDate) => (asked.push(from), days(BITSTAMP_START, to).filter((x) => x.date >= from));
    expect(await updateOhlc({ path, today, now: new Date('2011-10-01T01:17:00Z'), bitstamp })).toEqual({ changed: true, rows: 44 });
    const bytes = readFileSync(path, 'utf8');
    expect(await updateOhlc({ path, today, now: new Date('2011-10-01T07:17:00Z'), bitstamp })).toEqual({ changed: false, rows: 44 });
    expect(readFileSync(path, 'utf8')).toBe(bytes);
    expect(asked).toEqual([BITSTAMP_START, '2011-09-01']);
    expect(read()).toMatchObject({ schemaVersion: 1, dataset: 'btc-ohlc-daily', source: OHLC_SOURCE, fetchedAt: '2011-10-01T01:17:00.000Z' });
    const last = q('2011-09-30', 53);
    expect(read().rows.at(-1)).toEqual([last.date, last.open, last.high, last.low, last.close]);
  });

  test('after a pause longer than 30 days the next run fetches from the day after the stored file, so there is no gap', async () => {
    const asked: UtcDate[] = [];
    const bitstamp = async (from: UtcDate, to: UtcDate) => (asked.push(from), days(BITSTAMP_START, to).filter((x) => x.date >= from));
    await updateOhlc({ path, today, now: new Date(), bitstamp });
    expect(await updateOhlc({ path, today: d('2011-12-15'), now: new Date(), bitstamp })).toMatchObject({ changed: true, rows: 119 });
    expect(asked).toEqual([BITSTAMP_START, '2011-10-01']);
    expect(checkOhlc(read())).toEqual([]);
  });

  test('refuses a history with a gap; the keeping variant warns and leaves the stored file alone', async () => {
    await updateOhlc({ path, today, now: new Date(), bitstamp: async (_f, to) => days(BITSTAMP_START, to) });
    const bytes = readFileSync(path, 'utf8');
    const gappy = async () => [q('2011-10-05', 99)];
    await expect(updateOhlc({ path, today: d('2011-10-07'), now: new Date(), bitstamp: gappy })).rejects.toThrow(/gap: 2011-09-30 → 2011-10-05/);
    const kept = await updateOhlcOrKeep({ path, today: d('2011-10-07'), now: new Date(), bitstamp: async () => Promise.reject(new Error('503')) });
    expect(kept.warning).toMatch(/OHLC update failed, kept the stored file: Error: 503/);
    expect(readFileSync(path, 'utf8')).toBe(bytes);
  });
});

describe('checkOhlc', () => {
  const file = (rows: OhlcRow[], over: Partial<BtcOhlcDaily> = {}): BtcOhlcDaily => ({
    schemaVersion: 1,
    dataset: 'btc-ohlc-daily',
    source: OHLC_SOURCE,
    fetchedAt: '2026-12-06T01:17:00.000Z',
    dataHash: sha256(rows),
    columns: ['date', 'open', 'high', 'low', 'close'],
    rows,
    ...over,
  });
  const clean: OhlcRow[] = [['2011-08-18', 10.9, 10.9, 10.9, 10.9], ['2011-08-19', 10.9, 11.85, 10.9, 11.69]];

  test('passes clean candles', () => expect(checkOhlc(file(clean))).toEqual([]));
  test('fails a high below the close, a low above the open, a gap, a late start, a bad hash or a zero price', () => {
    expect(checkOhlc(file([clean[0]!, ['2011-08-19', 10.9, 11, 10.9, 11.69]]))).toEqual(['bad candle: 2011-08-19']);
    expect(checkOhlc(file([clean[0]!, ['2011-08-19', 10.9, 12, 11, 11.69]]))).toEqual(['bad candle: 2011-08-19']);
    expect(checkOhlc(file([clean[0]!, ['2011-08-21', 10.9, 12, 10, 11.69]]))).toEqual(['gap: 2011-08-18 → 2011-08-21']);
    expect(checkOhlc(file(clean.slice(1)))).toEqual(['first date is 2011-08-19, expected 2011-08-18']);
    expect(checkOhlc(file(clean, { dataHash: sha256([]) }))).toEqual(['dataHash does not match rows']);
    expect(checkOhlc(file([['2011-08-18', 0, 1, 0, 1]])).join()).toMatch(/must be > 0/);
  });
});
