import { describe, expect, test } from 'vitest';
import { parseUtcDate } from '../../src/lib/time.ts';
import { CHARTINSPECT_API, fetchChartInspect, privatePath } from './chartinspect.ts';

const KEY = 'test-key-123';
const range = { from: parseUtcDate('2024-01-01'), to: parseUtcDate('2024-01-03') };

function fakeFetch(res: () => Response) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), headers: (init?.headers ?? {}) as Record<string, string> });
    return res();
  }) as typeof fetch;
  return { f, calls };
}

const ok = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200 });

describe('fetchChartInspect', () => {
  test('asks for one daily bitcoin metric over the date range, with the key in a header and never in the URL', async () => {
    const rows = [{ date: '2024-01-01', value: 1.2 }];
    const { f, calls } = fakeFetch(ok({ success: true, data: rows, metadata: {} }));
    const out = await fetchChartInspect({ key: KEY, metric: 'mvrv-z-score', ...range, fetch: f });
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0]!.url);
    expect(`${url.origin}${url.pathname}`).toBe(`${CHARTINSPECT_API}/onchain/mvrv-z-score`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ chain: 'bitcoin', startDate: '2024-01-01', endDate: '2024-01-03', dataResolution: '1d', limit: '10000' });
    expect(calls[0]!.headers['x-api-key']).toBe(KEY);
    expect(calls[0]!.url).not.toContain(KEY);
    expect(out).toMatchObject({ source: 'chartinspect', metric: 'mvrv-z-score', from: '2024-01-01', to: '2024-01-03', rows });
  });

  test('fails without a key, before any request', async () => {
    const { f, calls } = fakeFetch(ok({}));
    await expect(fetchChartInspect({ key: undefined, metric: 'sopr', ...range, fetch: f })).rejects.toThrow(/CHARTINSPECT_API_KEY/);
    expect(calls).toHaveLength(0);
  });

  test('rejects a metric name that is not a plain slug', async () => {
    const { f } = fakeFetch(ok({}));
    for (const metric of ['../x', 'a/b', 'A B', '']) {
      await expect(fetchChartInspect({ key: KEY, metric, ...range, fetch: f })).rejects.toThrow(/metric/);
    }
  });

  test('an error status or an unsuccessful body fails, and the message never carries the key', async () => {
    for (const res of [() => new Response('no', { status: 403 }), ok({ success: false, error: 'nope' }), ok({ success: true, data: 'x' })]) {
      const { f } = fakeFetch(res);
      const err = await fetchChartInspect({ key: KEY, metric: 'sopr', ...range, fetch: f }).then(
        () => { throw new Error('expected a failure'); },
        (e: unknown) => e as Error,
      );
      expect(err.message).toMatch(/chartinspect/i);
      expect(err.message).not.toContain(KEY);
    }
  });
});

test('output goes under data/private/chartinspect/', () => {
  expect(privatePath('/repo/data/', 'sopr').replaceAll('\\', '/')).toBe('/repo/data/private/chartinspect/sopr.json');
});
