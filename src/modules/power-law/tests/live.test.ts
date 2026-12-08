import { afterEach, describe, expect, test, vi } from 'vitest';
import { checkLive, closesUrl, parseCloses, parseRate, RATE_URL, startLive, tAtMs, type LiveState } from '../../../lib/live.ts';
import { candlesUrl, parseCandles, priceSeries, statusText, utcTime } from '../ui/live.ts';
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
    expect(await checkLive('2026-12-05', fetchFn, () => at)).toEqual({ closes: [['2026-12-06', 46100]], rate: { at: Date.parse('2026-12-06T22:25:00Z'), price: 46250.7 }, checkedAt: at, ok: true, closesOk: true });
  });

  test('a failed request is reported and the other one still used', async () => {
    const fetchFn = (async (url: string) => (url === RATE_URL ? json({}, 429) : json({ data: [] }))) as unknown as typeof fetch;
    expect(await checkLive('2026-12-05', fetchFn, () => at)).toEqual({ closes: [], rate: null, checkedAt: at, ok: false, closesOk: true });
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    expect((await checkLive('2026-12-05', offline, () => at)).ok).toBe(false);
  });

  test('an answer of the wrong shape counts as that request failing', async () => {
    for (const body of [null, { data: 5 }]) {
      const fetchFn = (async (url: string) => (url === RATE_URL ? json(body) : json({ data: [{ time: '2026-12-06T00:00:00Z', PriceUSD: '46100' }] }))) as unknown as typeof fetch;
      expect(await checkLive('2026-12-05', fetchFn, () => at)).toEqual({ closes: [['2026-12-06', 46100]], rate: null, checkedAt: at, ok: false, closesOk: true });
      const badCloses = (async (url: string) => (url === RATE_URL ? json({ data: [] }) : json(body))) as unknown as typeof fetch;
      expect(await checkLive('2026-12-05', badCloses, () => at)).toMatchObject({ closes: [], ok: false, closesOk: false });
    }
  });
});

describe('status line', () => {
  const ok = (over: Partial<LiveState>): LiveState => ({ closes: [], rate: { at: Date.parse('2026-12-06T22:25:00Z'), price: 46250.7 }, checkedAt: at, ok: true, closesOk: true, ...over });

  test('before the first check', () => {
    expect(statusText(null, site)).toBe("Daily closes to Dec 5, 2026 come from the site's data (updated Dec 6, 03:05 UTC). Checking for newer prices…");
  });

  test('live price, no newer close', () => {
    expect(statusText(ok({}), site)).toBe(
      "Live price $46,251 at Dec 6, 22:25 UTC (Coin Metrics reference rate; checked Dec 6, 22:26 UTC). Daily closes to Dec 5, 2026 come from the site's data (updated Dec 6, 03:05 UTC). There is no newer close yet.",
    );
  });

  test('one and several newer closes', () => {
    expect(statusText(ok({ closes: [['2026-12-06', 46100]] }), site)).toContain("Daily closes to Dec 5, 2026 come from the site's data (updated Dec 6, 03:05 UTC), and Dec 6, 2026 was fetched live.");
    expect(statusText(ok({ closes: [['2026-12-06', 1], ['2026-12-07', 2]] }), site)).toContain('and Dec 6, 2026 to Dec 7, 2026 were fetched live.');
  });

  test('failure keeps the committed data and says so', () => {
    expect(statusText({ closes: [], rate: null, checkedAt: at, ok: false, closesOk: false }, site)).toBe(
      "Live price unavailable (checked Dec 6, 22:26 UTC). Daily closes to Dec 5, 2026 come from the site's data (updated Dec 6, 03:05 UTC). The check for newer closes failed.",
    );
    // Only the rate failed: the closes were still checked.
    expect(statusText({ closes: [], rate: null, checkedAt: at, ok: false, closesOk: true }, site)).toContain('. There is no newer close yet.');
    // Only the closes failed: the live price shows, and the line says the closes were not checked.
    const closesDown = statusText(ok({ ok: false, closesOk: false }), site);
    expect(closesDown.startsWith('Live price $46,251 ')).toBe(true);
    expect(closesDown.endsWith('(updated Dec 6, 03:05 UTC). The check for newer closes failed.')).toBe(true);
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

describe('startLive', () => {
  afterEach(() => vi.useRealTimers());
  /** A document whose visibility the test sets, and a fetch whose answers the test releases one check at a time. */
  function harness() {
    let state: DocumentVisibilityState = 'visible';
    const listeners: (() => void)[] = [];
    const doc = { get visibilityState() { return state; }, addEventListener: (_: string, fn: () => void) => listeners.push(fn), removeEventListener: () => {} } as unknown as Document;
    const setVisible = (v: boolean) => {
      state = v ? 'visible' : 'hidden';
      for (const fn of listeners) fn();
    };
    let rateCalls = 0;
    const pending: (() => void)[] = [];
    const fetchFn = ((url: string) => {
      if (url === RATE_URL) rateCalls++;
      return new Promise<Response>((resolve) => pending.push(() => resolve(json({ data: [] }))));
    }) as unknown as typeof fetch;
    const release = async () => {
      while (pending.length) pending.shift()!();
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    return { doc, setVisible, fetchFn, release, calls: () => rateCalls };
  }

  test('one check now, then one a minute; none while hidden; one on return', async () => {
    vi.useFakeTimers();
    const h = harness();
    const stop = startLive({ lastDate: '2026-12-05', onUpdate: () => {}, fetchFn: h.fetchFn, doc: h.doc });
    await h.release();
    expect(h.calls()).toBe(1);
    await vi.advanceTimersByTimeAsync(60_000);
    await h.release();
    expect(h.calls()).toBe(2);
    h.setVisible(false);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(h.calls()).toBe(2);
    h.setVisible(true);
    await h.release();
    expect(h.calls()).toBe(3);
    stop();
  });

  test('hiding and showing the tab while a check is in flight keeps a single chain of checks', async () => {
    vi.useFakeTimers();
    const h = harness();
    const stop = startLive({ lastDate: '2026-12-05', onUpdate: () => {}, fetchFn: h.fetchFn, doc: h.doc });
    expect(h.calls()).toBe(1);
    h.setVisible(false);
    h.setVisible(true);
    expect(h.calls()).toBe(1);
    await h.release();
    for (const n of [2, 3, 4]) {
      await vi.advanceTimersByTimeAsync(60_000);
      await h.release();
      expect(h.calls()).toBe(n);
    }
    stop();
  });

  test('a page that throws while drawing one result still gets the next check', async () => {
    vi.useFakeTimers();
    const h = harness();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const stop = startLive({ lastDate: '2026-12-05', onUpdate: () => { throw new Error('draw failed'); }, fetchFn: h.fetchFn, doc: h.doc });
    await h.release();
    await vi.advanceTimersByTimeAsync(60_000);
    await h.release();
    expect(h.calls()).toBe(2);
    expect(logged).toHaveBeenCalledWith(new Error('draw failed'));
    logged.mockRestore();
    stop();
  });
});

describe('the price series the chart and the readout share', () => {
  const t5 = tOf(parseUtcDate('2026-12-05'));
  const committed: [number, number][] = [[t5 - 1, 41000], [t5, 42000]];

  test('closes after the committed data join it; older ones are ignored', () => {
    const s = priceSeries(committed, [['2026-12-05', 1], ['2026-12-06', 46100]], null);
    expect(s.prices).toEqual([...committed, [t5 + 1, 46100]]);
    expect(s.live).toBeNull();
  });

  test('with no newer close the committed array itself is used', () => {
    expect(priceSeries(committed, [], null).prices).toBe(committed);
  });

  test('the live rate counts only when it is newer than the last close', () => {
    const rate = { at: Date.parse('2026-12-06T22:25:00Z'), price: 46250.7 };
    expect(priceSeries(committed, [], rate).live).toEqual({ ...rate, t: tAtMs(rate.at) });
    // A close for Dec 7 makes the Dec 6 evening rate older than the data.
    expect(priceSeries(committed, [['2026-12-07', 47000]], rate).live).toBeNull();
  });
});
