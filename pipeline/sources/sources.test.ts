import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parseUtcDate } from '../../src/lib/time.ts';
import { fetchBitstamp } from './bitstamp.ts';
import { fetchCoinMetrics } from './coinmetrics.ts';
import { HttpError, makeHttp } from './http.ts';
import { blockAtHeight, blockAtTime } from './mempool.ts';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

/** A fetch that answers from a routing function and records every URL it was asked for. */
function fakeFetch(route: (url: string) => Response) {
  const calls: string[] = [];
  const f = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    return route(url);
  }) as typeof fetch;
  return { f, calls };
}
const json = (body: string, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'application/json' } });
const http = (route: (url: string) => Response) => makeHttp({ fetch: fakeFetch(route).f, sleep: async () => {} });

describe('Coin Metrics', () => {
  // Page 1 is the newest two days and links to page 2 (older), as the live API pages.
  const route = (url: string) => json(fixture(url.includes('next_page_token') ? 'cm-page2.json' : 'cm-page1.json'));

  test('follows pagination and returns ascending daily closes', async () => {
    const rows = await fetchCoinMetrics(http(route), parseUtcDate('2026-12-05'));
    expect(rows).toEqual([
      { date: '2010-07-18', close: 0.08584 },
      { date: '2010-07-19', close: 0.0808 },
      { date: '2010-07-20', close: 0.0747357288135593 },
      { date: '2010-07-21', close: 0.0791928626534191 },
    ]);
  });

  test('drops the unfinished current UTC day', async () => {
    const rows = await fetchCoinMetrics(http(route), parseUtcDate('2010-07-21'));
    expect(rows.map((r) => r.date)).toEqual(['2010-07-18', '2010-07-19', '2010-07-20']);
  });

  test('rejects a non-numeric price instead of storing it', async () => {
    const bad = JSON.stringify({ data: [{ asset: 'btc', time: '2010-07-18T00:00:00.000000000Z', PriceUSD: 'n/a' }] });
    await expect(fetchCoinMetrics(http(() => json(bad)), parseUtcDate('2026-12-05'))).rejects.toThrow(/bad PriceUSD/);
  });
});

describe('Bitstamp', () => {
  /** Serves `body` for the first request and an empty page after it, like the end of history. */
  const onePage = (body: string) => {
    let served = false;
    return () => (served ? json(JSON.stringify({ data: { ohlc: [] } })) : ((served = true), json(body)));
  };

  test("returns each day's candle, dropping the unfinished current day", async () => {
    const rows = await fetchBitstamp(
      http(onePage(fixture('bitstamp-recent.json'))),
      parseUtcDate('2026-12-03'),
      parseUtcDate('2026-12-05'),
    );
    expect(rows).toEqual([
      { date: '2026-12-03', open: 58864.75, high: 59563.72, low: 50713.05, close: 52758.53 },
      { date: '2026-12-04', open: 52760.5, high: 53530, low: 41666, close: 45413.76 },
    ]);
  });

  test('pages forward from the last candle until today', async () => {
    const candle = (day: string) => ({ timestamp: String(Date.parse(`${day}T00:00:00Z`) / 1000), open: '1', high: '1', low: '1', close: '1', volume: '1' });
    const { f, calls } = fakeFetch((url) =>
      json(JSON.stringify({ data: { ohlc: url.includes(`start=${Date.parse('2026-12-01T00:00:00Z') / 1000}`) ? [candle('2026-12-01'), candle('2026-12-02')] : [candle('2026-12-03')] } })),
    );
    const rows = await fetchBitstamp(makeHttp({ fetch: f, sleep: async () => {} }), parseUtcDate('2026-12-01'), parseUtcDate('2026-12-04'));
    expect(rows.map((r) => r.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain(`start=${Date.parse('2026-12-03T00:00:00Z') / 1000}`);
  });

  test('a zero-volume day is a flat candle at the previous close; an inconsistent candle is refused', async () => {
    const stale = JSON.stringify({ data: { ohlc: [{ timestamp: String(Date.parse('2015-01-06T00:00:00Z') / 1000), open: '277', high: '277', low: '277', close: '277', volume: '0.00000000' }] } });
    const rows = await fetchBitstamp(http(onePage(stale)), parseUtcDate('2015-01-06'), parseUtcDate('2015-01-08'));
    expect(rows).toEqual([{ date: '2015-01-06', open: 277, high: 277, low: 277, close: 277 }]);
    const bad = stale.replace('"high":"277"', '"high":"270"');
    await expect(fetchBitstamp(http(onePage(bad)), parseUtcDate('2015-01-06'), parseUtcDate('2015-01-08'))).rejects.toThrow('bad candle');
  });
});

describe('mempool.space', () => {
  test('resolves a height to its block hash and header time', async () => {
    const route = (url: string) =>
      url.endsWith('/block-height/840000') ? new Response(fixture('mempool-height-840000.txt')) : json(fixture('mempool-block-840000.json'));
    expect(await blockAtHeight(http(route), 840000)).toEqual({
      height: 840000,
      hash: '0000000000000000000320283a032748cef8227873ff4872689bf23f1cda83a5',
      timestamp: 1713571767,
    });
  });

  test('finds the last block at or before a time', async () => {
    const midnight = Date.parse('2026-12-05T00:00:00Z') / 1000;
    const block = await blockAtTime(http(() => json(fixture('mempool-ts-1796428800.json'))), midnight);
    expect(block.height).toBe(978806);
    expect(block.timestamp).toBeLessThanOrEqual(midnight);
  });
});

describe('HTTP retries', () => {
  test('retries a 503 and then succeeds', async () => {
    let n = 0;
    const { f, calls } = fakeFetch(() => (n++ === 0 ? new Response('busy', { status: 503 }) : json('{"ok":true}')));
    expect(await makeHttp({ fetch: f, sleep: async () => {} }).json('https://x.test/a')).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
  });

  test('does not retry a 404', async () => {
    const { f, calls } = fakeFetch(() => new Response('nope', { status: 404 }));
    await expect(makeHttp({ fetch: f, sleep: async () => {} }).json('https://x.test/a')).rejects.toBeInstanceOf(HttpError);
    expect(calls).toHaveLength(1);
  });

  test('gives up after the retry budget', async () => {
    const { f, calls } = fakeFetch(() => new Response('busy', { status: 500 }));
    await expect(makeHttp({ fetch: f, retries: 2, sleep: async () => {} }).json('https://x.test/a')).rejects.toMatchObject({ status: 500 });
    expect(calls).toHaveLength(3);
  });

  test('retries network errors', async () => {
    let n = 0;
    const f = (async () => {
      if (n++ === 0) throw new TypeError('fetch failed');
      return json('{"ok":true}');
    }) as typeof fetch;
    expect(await makeHttp({ fetch: f, sleep: async () => {} }).json('https://x.test/a')).toEqual({ ok: true });
  });
});
