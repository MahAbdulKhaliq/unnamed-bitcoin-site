import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { BtcUsdDaily, PriceRow } from '../../src/lib/data/types.ts';
import { parseUtcDate, type UtcDate } from '../../src/lib/time.ts';
import type { DailyQuote } from '../sources/bitstamp.ts';
import type { DailyClose } from '../sources/coinmetrics.ts';
import { BITSTAMP_START, mergePrices, updatePrices, type PriceSourcesIO } from './update-prices.ts';

const d = parseUtcDate;
const cmq = (date: string, close: number): DailyClose => ({ date: d(date), close });
const bsq = (date: string, close: number, low: number | null = close * 0.95): DailyQuote => ({ date: d(date), close, low });

describe('mergePrices', () => {
  test('uses Coin Metrics closes and Bitstamp lows', () => {
    const { rows, flags } = mergePrices([], [cmq('2026-12-03', 52984.74), cmq('2026-12-04', 45168.27)], [bsq('2026-12-03', 52758.53, 50713.05), bsq('2026-12-04', 45413.76, 41666)]);
    expect(rows).toEqual([
      ['2026-12-03', 52984.74, 50713.05, 'cm'],
      ['2026-12-04', 45168.27, 41666, 'cm'],
    ]);
    expect(flags).toEqual([]);
  });

  test('a Coin Metrics outage fills new days from Bitstamp and keeps stored Coin Metrics closes', () => {
    const stored: PriceRow[] = [['2026-12-03', 52984.74, 50713.05, 'cm']];
    const { rows } = mergePrices(stored, [], [bsq('2026-12-03', 52758.53, 50713.05), bsq('2026-12-04', 45413.76, 41666)]);
    expect(rows).toEqual([
      ['2026-12-03', 52984.74, 50713.05, 'cm'],
      ['2026-12-04', 45413.76, 41666, 'bitstamp'],
    ]);
  });

  test('a later Coin Metrics success replaces Bitstamp-filled closes', () => {
    const stored: PriceRow[] = [['2026-12-04', 45413.76, 41666, 'bitstamp']];
    const { rows } = mergePrices(stored, [cmq('2026-12-04', 45168.27)], []);
    expect(rows).toEqual([['2026-12-04', 45168.27, 41666, 'cm']]);
  });

  test('days neither source returned are kept as stored', () => {
    const stored: PriceRow[] = [['2010-07-18', 0.08584, null, 'cm']];
    expect(mergePrices(stored, [], [bsq('2026-12-04', 45413.76)]).rows[0]).toEqual(['2010-07-18', 0.08584, null, 'cm']);
  });

  test('flags a new day where the sources differ by more than 3%', () => {
    const { flags } = mergePrices([], [cmq('2026-11-13', 68096)], [bsq('2026-11-13', 64113)]);
    expect(flags).toEqual([{ kind: 'sources', date: '2026-11-13', coinmetrics: 68096, bitstamp: 64113 }]);
  });

  test('flags a Coin Metrics revision of more than 3% to a stored day, however old', () => {
    const stored: PriceRow[] = [['2011-10-19', 2.5, null, 'cm']];
    const { flags } = mergePrices(stored, [cmq('2011-10-19', 2.6)], [], { checkFrom: d('2026-11-05') });
    expect(flags).toEqual([{ kind: 'revision', date: '2011-10-19', stored: 2.5, revised: 2.6 }]);
  });

  test('does not flag a small revision, an allow-listed one, or Coin Metrics replacing a Bitstamp close', () => {
    const stored: PriceRow[] = [['2011-10-19', 2.5, null, 'cm']];
    expect(mergePrices(stored, [cmq('2011-10-19', 2.52)], []).flags).toEqual([]);
    expect(mergePrices(stored, [cmq('2011-10-19', 2.6)], [], { allow: new Set(['2011-10-19']) }).flags).toEqual([]);
    const filled: PriceRow[] = [['2026-12-04', 45413.76, 41666, 'bitstamp']];
    expect(mergePrices(filled, [cmq('2026-12-04', 45168.27)], []).flags).toEqual([]);
  });

  test('does not flag a 2% difference, confirmed history, or an allow-listed day', () => {
    expect(mergePrices([], [cmq('2026-11-13', 68096)], [bsq('2026-11-13', 68096 * 1.02)]).flags).toEqual([]);
    const history: PriceRow[] = [['2011-10-19', 2.5, null, 'cm']];
    expect(mergePrices(history, [cmq('2011-10-19', 2.5)], [bsq('2011-10-19', 4.4)]).flags).toEqual([]);
    expect(mergePrices([], [cmq('2026-11-13', 68096)], [bsq('2026-11-13', 64113)], { allow: new Set(['2026-11-13']) }).flags).toEqual([]);
  });

  test('does not flag days before checkFrom, even on a first backfill', () => {
    expect(mergePrices([], [cmq('2011-10-19', 2.5)], [bsq('2011-10-19', 4.4)], { checkFrom: d('2026-11-05') }).flags).toEqual([]);
  });
});

describe('updatePrices', () => {
  let dir: string;
  let path: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'prices-'));
    path = join(dir, 'btc-usd.json');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const today = d('2026-12-05');
  /** Sources that serve a fixed two-day history and record the Bitstamp start date they were asked for. */
  function sources(overrides: Partial<PriceSourcesIO> = {}) {
    const bitstampFrom: UtcDate[] = [];
    const io: PriceSourcesIO = {
      coinmetrics: async () => [cmq('2026-12-03', 52984.74), cmq('2026-12-04', 45168.27)],
      bitstamp: async (from) => {
        bitstampFrom.push(from);
        return [bsq('2026-12-03', 52758.53, 50713.05), bsq('2026-12-04', 45413.76, 41666)];
      },
      ...overrides,
    };
    return { io, bitstampFrom };
  }
  const read = () => JSON.parse(readFileSync(path, 'utf8')) as BtcUsdDaily;

  test('a second run with the same upstream data writes nothing', async () => {
    const s = sources();
    const first = await updatePrices({ path, today, now: new Date('2026-12-05T01:17:00Z'), io: s.io });
    const bytes = readFileSync(path, 'utf8');
    const second = await updatePrices({ path, today, now: new Date('2026-12-05T07:17:00Z'), io: s.io });
    expect(first.changed).toBe(true);
    expect(second.changed).toBe(false);
    expect(readFileSync(path, 'utf8')).toBe(bytes);
    expect(read().fetchedAt).toBe('2026-12-05T01:17:00.000Z');
  });

  test('backfills lows from Bitstamp history first, then fetches only the last 30 days', async () => {
    const s = sources();
    await updatePrices({ path, today, now: new Date(), io: s.io });
    await updatePrices({ path, today, now: new Date(), io: s.io });
    expect(s.bitstampFrom).toEqual([BITSTAMP_START, '2026-11-05']);
  });

  test('a Coin Metrics outage still updates, with rows marked bitstamp and a warning', async () => {
    const s = sources({ coinmetrics: async () => { throw new Error('503'); } });
    const r = await updatePrices({ path, today, now: new Date(), io: s.io });
    expect(r.warnings).toEqual(['Coin Metrics failed: Error: 503']);
    expect(read().rows.map((row) => row[3])).toEqual(['bitstamp', 'bitstamp']);
  });

  test('fails without writing when every source fails', async () => {
    const fail = async () => { throw new Error('down'); };
    await expect(updatePrices({ path, today, now: new Date(), io: { coinmetrics: fail, bitstamp: fail } })).rejects.toThrow(/All price sources failed/);
    expect(() => readFileSync(path)).toThrow();
  });

  test('fails without writing when the cross-check trips', async () => {
    const s = sources({ bitstamp: async () => [bsq('2026-12-04', 45168.27 * 1.06)] });
    await expect(updatePrices({ path, today, now: new Date(), io: s.io })).rejects.toThrow(/Cross-check failed[\s\S]*2026-12-04/);
    expect(() => readFileSync(path)).toThrow();
  });

  test('a large Coin Metrics revision fails without changing the stored file', async () => {
    await updatePrices({ path, today, now: new Date(), io: sources().io });
    const bytes = readFileSync(path, 'utf8');
    const revised = sources({ coinmetrics: async () => [cmq('2026-12-03', 52984.74 * 1.06), cmq('2026-12-04', 45168.27)] });
    await expect(updatePrices({ path, today, now: new Date(), io: revised.io })).rejects.toThrow(/2026-12-03: revised from 52984.74 to/);
    expect(readFileSync(path, 'utf8')).toBe(bytes);
  });
});
