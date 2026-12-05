import { describe, expect, test } from 'vitest';
import type { BtcHalvings, BtcUsdDaily } from '../src/lib/data/types.ts';
import { validateDataset } from './schema.ts';

const prices = (): BtcUsdDaily => ({
  schemaVersion: 1,
  dataset: 'btc-usd-daily',
  cutoff: 'close = price at 00:00 UTC after the date',
  sources: [
    { id: 'cm', name: 'Coin Metrics Community API, PriceUSD', url: 'https://community-api.coinmetrics.io/v4', licence: 'CC BY-NC 4.0' },
    { id: 'bitstamp', name: 'Bitstamp OHLC', url: 'https://www.bitstamp.net/api/v2/ohlc/btcusd/', licence: 'Bitstamp API terms' },
  ],
  fetchedAt: '2026-12-05T01:17:00.000Z',
  dataHash: 'sha256:' + 'a'.repeat(64),
  columns: ['date', 'close', 'low', 'src'],
  rows: [
    ['2026-12-03', 52984.74, 41666, 'cm'],
    ['2026-12-04', 45168.27, 40782.16, 'bitstamp'],
    ['2010-07-18', 0.0858, null, 'cm'],
  ],
});

const halvings = (): BtcHalvings => ({
  schemaVersion: 1,
  dataset: 'btc-halvings',
  source: { name: 'mempool.space', url: 'https://mempool.space/api' },
  fetchedAt: '2026-12-05T01:17:00.000Z',
  dataHash: 'sha256:' + 'b'.repeat(64),
  past: [{ height: 210000, hash: '000000000000048b95347e83192f69cf0366076336c639f9b7228e9ba171342e', timestamp: 1354116278, date: '2012-11-28' }],
  estimate: {
    anchor: { height: 978800, timestamp: 1796428000, date: '2026-12-04' },
    windowBlocks: 52416,
    blockTimeSeconds: 602.3,
    rangeRule: '±3% of remaining time, minimum 7 days',
    next: [{ height: 1050000, date: '2028-04-14', earliest: '2028-03-30', latest: '2028-04-29' }],
  },
});

describe('prices schema', () => {
  test('accepts a well-formed file', () => expect(validateDataset('prices', prices())).toEqual({ ok: true }));
  const { cutoff: _cutoff, ...withoutCutoff } = prices();
  test.each<[string, unknown]>([
    ['an unsupported schemaVersion', { ...prices(), schemaVersion: 2 }],
    ['a missing cutoff', withoutCutoff],
    ['a zero close', { ...prices(), rows: [['2026-12-03', 0, null, 'cm']] }],
    ['an impossible date', { ...prices(), rows: [['2026-02-30', 1, null, 'cm']] }],
    ['an unknown source', { ...prices(), rows: [['2026-12-03', 1, null, 'yahoo']] }],
    ['a row with an extra column', { ...prices(), rows: [['2026-12-03', 1, null, 'cm', 1]] }],
    ['a malformed hash', { ...prices(), dataHash: 'abc' }],
  ])('rejects %s', (_name, file) => {
    expect(validateDataset('prices', file).ok).toBe(false);
  });
});

describe('halvings schema', () => {
  test('accepts a well-formed file', () => expect(validateDataset('halvings', halvings())).toEqual({ ok: true }));
  test('rejects a height that is not a halving height', () => {
    const h = halvings();
    expect(validateDataset('halvings', { ...h, past: [{ ...h.past[0], height: 210001 }] }).ok).toBe(false);
  });
  test('rejects an estimate without a range', () => {
    const h = halvings();
    const { earliest: _earliest, ...noRange } = h.estimate.next[0]!;
    expect(validateDataset('halvings', { ...h, estimate: { ...h.estimate, next: [noRange] } }).ok).toBe(false);
  });
});
