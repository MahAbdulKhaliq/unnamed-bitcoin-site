import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { BtcUsdDaily } from '../src/lib/data/types.ts';
import { parseUtcDate } from '../src/lib/time.ts';
import { httpWithForcedFailures, parseForceFail, withForcedFailures } from './force-fail.ts';
import { updatePrices, type PriceSourcesIO } from './steps/update-prices.ts';

const d = parseUtcDate;
const today = d('2026-12-05');
const io: PriceSourcesIO = {
  coinmetrics: async () => [{ date: d('2026-12-03'), close: 52984.74 }, { date: d('2026-12-04'), close: 45168.27 }],
  bitstamp: async () => [
    { date: d('2026-12-03'), open: 58864.75, high: 59563.72, low: 50713.05, close: 52758.53 },
    { date: d('2026-12-04'), open: 52760.5, high: 53530, low: 41666, close: 45413.76 },
  ],
};

describe('parseForceFail', () => {
  test('reads an empty value, one source, or a list', () => {
    expect([...parseForceFail(undefined)]).toEqual([]);
    expect([...parseForceFail('')]).toEqual([]);
    expect([...parseForceFail('coinmetrics')]).toEqual(['coinmetrics']);
    expect([...parseForceFail('coinmetrics, bitstamp')]).toEqual(['coinmetrics', 'bitstamp']);
    expect([...parseForceFail('mempool')]).toEqual(['mempool']);
  });
  test('mempool fails every halvings request; other names leave it alone', async () => {
    const http = { json: async () => 'ok', text: async () => 'ok' };
    await expect(httpWithForcedFailures(http, parseForceFail('mempool')).json('u')).rejects.toThrow(/mempool forced to fail/);
    expect(httpWithForcedFailures(http, parseForceFail('coinmetrics'))).toBe(http);
  });
  test('rejects an unknown source instead of silently running normally', () => {
    expect(() => parseForceFail('coinmetric')).toThrow(/unknown source coinmetric/);
  });
});

describe('the failure paths, driven by FORCE_FAIL', () => {
  let dir: string;
  let path: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'force-fail-'));
    path = join(dir, 'btc-usd.json');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const run = (value: string) => updatePrices({ path, today, now: new Date('2026-12-05T01:17:00Z'), io: withForcedFailures(io, parseForceFail(value)) });
  const read = () => JSON.parse(readFileSync(path, 'utf8')) as BtcUsdDaily;

  test('coinmetrics: the update succeeds with the new days marked bitstamp, and a normal run replaces them', async () => {
    const r = await run('coinmetrics');
    expect(r.warnings).toEqual(['Coin Metrics failed: Error: coinmetrics forced to fail (FORCE_FAIL)']);
    expect(read().rows.map((row) => row[2])).toEqual(['bitstamp', 'bitstamp']);
    await run('');
    expect(read().rows.map((row) => [row[1], row[2]])).toEqual([[52984.74, 'cm'], [45168.27, 'cm']]);
  });

  test('coinmetrics,bitstamp: the update fails and the stored file is untouched', async () => {
    await run('');
    const before = readFileSync(path, 'utf8');
    await expect(run('coinmetrics,bitstamp')).rejects.toThrow(/All price sources failed/);
    expect(readFileSync(path, 'utf8')).toBe(before);
  });

  test('bitstamp alone: closes still come from Coin Metrics, with a warning', async () => {
    await run('');
    const r = await run('bitstamp');
    expect(r.warnings).toEqual(['Bitstamp failed: Error: bitstamp forced to fail (FORCE_FAIL)']);
    expect(read().rows.map((row) => [row[1], row[2]])).toEqual([[52984.74, 'cm'], [45168.27, 'cm']]);
  });
});
