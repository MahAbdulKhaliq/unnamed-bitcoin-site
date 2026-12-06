import { describe, expect, test } from 'vitest';
import { candlesUrl, checkLive, closesUrl, parseCandles, parseCloses, parseRate, RATE_URL, statusText, tAtMs, utcTime, type LiveState } from '../ui/live.ts';
import { parseUtcDate, tOf } from '../../../lib/time.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const site = { lastDate: '2026-12-05', fetchedAt: '2026-12-06T03:05:54.446Z' };
const at = Date.parse('2026-12-06T22:26:10Z');

describe('parsing Coin Metrics', () => {
  test('closes after the last committed date, oldest first; bad rows dropped', () => {
    const body = {
      data: [
        { time: '2026-12-07T00:00:00.000000000Z', PriceUSD: '47000.5' },
        { time: '2026-12-05T00:00:00.000000000Z', PriceUSD: '42835.44' },
        { time: '2026-12-06T00:00:00.000000000Z', PriceUSD: '46100' },
        { time: '2026-12-08T00:00:00.000000000Z', PriceUSD: 'NaN' },
        { time: '2026-12-09T00:00:00.000000000Z' },
      ],
    };
    expect(parseCloses(body, '2026-12-05')).toEqual([['2026-12-06', 46100], ['2026-12-07', 47000.5]]);
    expect(parseCloses({}, '2026-12-05')).toEqual([]);
  });

  test('the latest reference rate, or null when missing or broken', () => {
    expect(parseRate({ data: [{ time: '2026-12-06T22:25:00.000000000Z', ReferenceRateUSD: '46250.7' }] })).toEqual({ at: Date.parse('2026-12-06T22:25:00Z'), price: 46250.7 });
    expect(parseRate({ data: [] })).toBeNull();
    expect(parseRate({ data: [{ time: 'x', ReferenceRateUSD: '1' }] })).toBeNull();
  });

  test('the closes request starts the day after the committed data', () => {
    expect(closesUrl('2026-12-05')).toContain('start_time=2026-12-06');
    expect(closesUrl('2026-12-31')).toContain('start_time=2027-01-01');
  });
});

describe('checkLive', () => {
  test('both requests answered', async () => {
    const fetchFn = (async (url: string) =>
      url === RATE_URL ? json({ data: [{ time: '2026-12-06T22:25:00Z', ReferenceRateUSD: '46250.7' }] }) : json({ data: [{ time: '2026-12-06T00:00:00Z', PriceUSD: '46100' }] })) as unknown as typeof fetch;
    expect(await checkLive('2026-12-05', fetchFn, () => at)).toEqual({ closes: [['2026-12-06', 46100]], rate: { at: Date.parse('2026-12-06T22:25:00Z'), price: 46250.7 }, checkedAt: at, ok: true });
  });

  test('a failed request is reported and the other one still used', async () => {
    const fetchFn = (async (url: string) => (url === RATE_URL ? json({}, 429) : json({ data: [] }))) as unknown as typeof fetch;
    expect(await checkLive('2026-12-05', fetchFn, () => at)).toEqual({ closes: [], rate: null, checkedAt: at, ok: false });
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    expect((await checkLive('2026-12-05', offline, () => at)).ok).toBe(false);
  });
});

describe('status line', () => {
  const ok = (over: Partial<LiveState>): LiveState => ({ closes: [], rate: { at: Date.parse('2026-12-06T22:25:00Z'), price: 46250.7 }, checkedAt: at, ok: true, ...over });

  test('before the first check', () => {
    expect(statusText(null, site)).toBe("Daily closes to Dec 5, 2026 from the site's data (updated Dec 6, 03:05 UTC). Checking for newer prices…");
  });

  test('live price, no newer close', () => {
    expect(statusText(ok({}), site)).toBe(
      "Live price $46,251 at Dec 6, 22:25 UTC (Coin Metrics reference rate; checked Dec 6, 22:26 UTC). Daily closes to Dec 5, 2026 from the site's data (updated Dec 6, 03:05 UTC); no newer close yet.",
    );
  });

  test('one and several newer closes', () => {
    expect(statusText(ok({ closes: [['2026-12-06', 46100]] }), site)).toContain("Daily closes to Dec 6, 2026: to Dec 5, 2026 from the site's data (updated Dec 6, 03:05 UTC), Dec 6, 2026 fetched live.");
    expect(statusText(ok({ closes: [['2026-12-06', 1], ['2026-12-07', 2]] }), site)).toContain('Dec 6, 2026 to Dec 7, 2026 fetched live.');
  });

  test('failure keeps the committed data and says so', () => {
    expect(statusText({ closes: [], rate: null, checkedAt: at, ok: false }, site)).toBe(
      "Live price unavailable (checked Dec 6, 22:26 UTC). Daily closes to Dec 5, 2026 from the site's data (updated Dec 6, 03:05 UTC).",
    );
  });

  test('times are UTC and the live point sits at a fractional day', () => {
    expect(utcTime(Date.parse('2026-01-02T03:04:00Z'))).toBe('Jan 2, 03:04 UTC');
    expect(tAtMs(Date.parse('2026-12-06T12:00:00Z'))).toBeCloseTo(tOf(parseUtcDate('2026-12-06')) + 0.5, 9);
  });
});

describe('Bitstamp candles', () => {
  const k = (day: string, o: string, h: string, l: string, c: string) => ({ timestamp: String(Date.parse(`${day}T00:00:00Z`) / 1000), open: o, high: h, low: l, close: c, volume: '1' });
  test('asks for the days after the committed file, today included', () => {
    expect(candlesUrl('2026-12-05', at)).toContain('limit=1');
    expect(candlesUrl('2026-12-01', at)).toContain('limit=5');
    expect(candlesUrl('2020-01-01', at)).toContain('limit=1000');
  });
  test('keeps days after the file, marks the one still trading, and drops impossible candles', () => {
    const body = { data: { ohlc: [k('2026-12-06', '43025', '46500', '42900', '46200'), k('2026-12-05', '1', '1', '1', '1'), k('2026-12-07', '46200', '46000', '45000', '45500'), k('2026-12-04', 'x', '1', '1', '1')] } };
    expect(parseCandles(body, '2026-12-05', at)).toEqual([['2026-12-06', 43025, 46500, 42900, 46200, true]]);
    expect(parseCandles(body, '2026-12-05', Date.parse('2026-12-07T00:00:01Z'))[0]![5]).toBe(false);
    expect(parseCandles({}, '2026-12-05', at)).toEqual([]);
  });
});
