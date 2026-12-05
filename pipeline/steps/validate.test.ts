import { describe, expect, test } from 'vitest';
import type { BtcHalvings, BtcUsdDaily, PriceRow } from '../../src/lib/data/types.ts';
import { sha256 } from '../json-file.ts';
import { PRICE_SOURCES } from './update-prices.ts';
import { forecastHalvings, WINDOW_BLOCKS } from './update-halvings.ts';
import { checkHalvings, checkPrices } from './validate.ts';

const CLEAN: PriceRow[] = [
  ['2010-07-18', 0.08584, null, 'cm'],
  ['2010-07-19', 0.0808, null, 'cm'],
  ['2010-07-20', 0.07474, null, 'cm'],
  ['2010-07-21', 0.07921, null, 'cm'],
  ['2010-07-22', 0.0705, null, 'cm'],
  ['2010-07-23', 0.06262, null, 'cm'],
];

function file(rows: PriceRow[], over: Partial<BtcUsdDaily> = {}): BtcUsdDaily {
  return {
    schemaVersion: 1,
    dataset: 'btc-usd-daily',
    cutoff: 'close = price at 00:00 UTC after the date',
    sources: PRICE_SOURCES,
    fetchedAt: '2026-12-05T01:17:00.000Z',
    dataHash: sha256(rows),
    columns: ['date', 'close', 'low', 'src'],
    rows,
    ...over,
  };
}
const withRow = (i: number, row: PriceRow) => CLEAN.map((r, j) => (j === i ? row : r));

describe('checkPrices', () => {
  test('clean data passes', () => {
    expect(checkPrices(file(CLEAN))).toEqual([]);
  });

  test('a missing day fails', () => {
    expect(checkPrices(file(CLEAN.filter((_, i) => i !== 2)))).toEqual(['gap: 2010-07-19 → 2010-07-21']);
  });

  test('unsorted rows fail', () => {
    const rows = [CLEAN[0]!, CLEAN[2]!, CLEAN[1]!, ...CLEAN.slice(3)];
    expect(checkPrices(file(rows))).toContain('unsorted: 2010-07-19 after 2010-07-20');
  });

  test('a duplicate day fails', () => {
    const rows = [...CLEAN.slice(0, 3), CLEAN[2]!, ...CLEAN.slice(3)];
    expect(checkPrices(file(rows))).toEqual(['duplicate: 2010-07-20']);
  });

  test('a one-day spike that reverts fails unless allow-listed', () => {
    const rows = withRow(3, ['2010-07-21', 0.2, null, 'cm']); // ln +0.98 then −1.04
    expect(checkPrices(file(rows))).toEqual(['spike: 2010-07-21 (0.07474 → 0.2 → 0.0705)']);
    expect(checkPrices(file(rows), new Set(['2010-07-21']))).toEqual([]);
  });

  test('a large move that does not revert is not a spike', () => {
    const rows = withRow(4, ['2010-07-22', 0.1, null, 'cm']).map((r, j) => (j === 5 ? (['2010-07-23', 0.14, null, 'cm'] as PriceRow) : r)); // ln +0.23 then +0.34
    expect(checkPrices(file(rows))).toEqual([]);
  });

  test('a wrong schemaVersion fails', () => {
    const bad = { ...file(CLEAN), schemaVersion: 2 } as unknown;
    expect(checkPrices(bad).join('\n')).toMatch(/schemaVersion/);
  });

  test('history must start on 2010-07-18', () => {
    expect(checkPrices(file(CLEAN.slice(1)))).toEqual(['first date is 2010-07-19, expected 2010-07-18']);
  });

  test('a dataHash that does not match the rows fails', () => {
    expect(checkPrices(file(CLEAN, { dataHash: sha256([]) }))).toEqual(['dataHash does not match rows']);
  });
});

describe('checkHalvings', () => {
  const block = (height: number) => ({ height, hash: height.toString(16).padStart(64, '0'), timestamp: 1_231_006_505 + height * 600 });
  function halvings(heights: number[]): BtcHalvings {
    const past = heights.map((h) => ({ ...block(h), date: new Date(block(h).timestamp * 1000).toISOString().slice(0, 10) }));
    const estimate = forecastHalvings(block(978_806), block(978_806 - WINDOW_BLOCKS));
    return { schemaVersion: 1, dataset: 'btc-halvings', source: { name: 'mempool.space', url: 'https://mempool.space/api' }, fetchedAt: '2026-12-05T01:17:00.000Z', dataHash: sha256({ past, estimate }), past, estimate };
  }

  test('all four past halvings and the next estimate pass', () => {
    expect(checkHalvings(halvings([210_000, 420_000, 630_000, 840_000]))).toEqual([]);
  });

  test('a missing past halving fails', () => {
    expect(checkHalvings(halvings([210_000, 420_000, 840_000]))).toEqual(['past[2] is height 840000, expected 630000']);
  });

  const rehash = (f: BtcHalvings): BtcHalvings => ({ ...f, dataHash: sha256({ past: f.past, estimate: f.estimate }) });

  test('a past date that does not match its block timestamp fails', () => {
    const f = halvings([210_000, 420_000, 630_000, 840_000]);
    f.past[1] = { ...f.past[1]!, date: '2099-01-01' };
    expect(checkHalvings(rehash(f))).toEqual([`past[1] date 2099-01-01 does not match its timestamp (${f.past[1].timestamp})`]);
  });

  test('an estimate whose range does not contain its date fails', () => {
    const f = halvings([210_000, 420_000, 630_000, 840_000]);
    f.estimate.next[0] = { ...f.estimate.next[0]!, earliest: '2029-01-01' };
    expect(checkHalvings(rehash(f))).toEqual([`next[0] range 2029-01-01…${f.estimate.next[0].latest} does not contain ${f.estimate.next[0].date}`]);
  });
});
