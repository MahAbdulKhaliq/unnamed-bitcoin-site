// Live prices in the browser, with no redeploy: Coin Metrics' community API (the site's close source) answers pages
// directly. New daily closes after the committed data, and the latest one-minute reference rate, polled while the
// tab is visible. The fit, extremes and validation stay as built.
import { formatDate, formatPrice } from '../../../lib/chart/format.ts';
import { addDays, parseUtcDate, tOf } from '../../../lib/time.ts';

const API = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics';
/** Daily closes dated after `lastDate` (a close is dated by its UTC day, as in the pipeline). */
export const closesUrl = (lastDate: string) => `${API}?assets=btc&metrics=PriceUSD&frequency=1d&page_size=100&start_time=${addDays(parseUtcDate(lastDate), 1)}`;
/** The latest one-minute reference rate. */
export const RATE_URL = `${API}?assets=btc&metrics=ReferenceRateUSD&frequency=1m&page_size=1&paging_from=end`;

export interface LiveState {
  /** Closes after the committed data, oldest first. */
  closes: [string, number][];
  /** The latest reference rate and its time (ms since the epoch). */
  rate: { at: number; price: number } | null;
  /** When this check finished (ms since the epoch). */
  checkedAt: number;
  /** False when either request failed; what did arrive is still used. */
  ok: boolean;
  /** Whether the closes request answered; when it did not, `closes` is empty and says nothing new. */
  closesOk: boolean;
}

type Rows = { data?: { time?: string; [metric: string]: string | undefined }[] };
const positive = (s: string | undefined) => {
  const v = Number(s);
  return Number.isFinite(v) && v > 0 ? v : null;
};

export function parseCloses(body: Rows, lastDate: string): [string, number][] {
  const out: [string, number][] = [];
  for (const r of body.data ?? []) {
    const date = r.time?.slice(0, 10);
    const v = positive(r.PriceUSD);
    if (date && v !== null && date > lastDate) out.push([date, v]);
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

export function parseRate(body: Rows): LiveState['rate'] {
  const r = body.data?.at(-1);
  const at = r?.time ? Date.parse(r.time) : NaN;
  const price = positive(r?.ReferenceRateUSD);
  return Number.isFinite(at) && price !== null ? { at, price } : null;
}

/** One check: both requests, each allowed to fail on its own. */
export async function checkLive(lastDate: string, fetchFn: typeof fetch = fetch, now: () => number = Date.now): Promise<LiveState> {
  const get = async (url: string) => {
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Rows;
  };
  // Parsing inside each request, so an answer of the wrong shape counts as that request failing.
  const [closes, rate] = await Promise.allSettled([get(closesUrl(lastDate)).then((b) => parseCloses(b, lastDate)), get(RATE_URL).then(parseRate)]);
  return {
    closes: closes.status === 'fulfilled' ? closes.value : [],
    rate: rate.status === 'fulfilled' ? rate.value : null,
    checkedAt: now(),
    ok: closes.status === 'fulfilled' && rate.status === 'fulfilled',
    closesOk: closes.status === 'fulfilled',
  };
}

/** Fractional t (days since 2009-01-03) of a moment, for the live point. */
export const tAtMs = (ms: number) => tOf(parseUtcDate('2009-01-03')) + (ms - Date.parse('2009-01-03T00:00:00Z')) / 86_400_000;

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec 6, 22:26 UTC". */
export function utcTime(ms: number): string {
  const d = new Date(ms);
  const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `${MONTH[d.getUTCMonth()]} ${d.getUTCDate()}, ${hm} UTC`;
}
const day = (date: string) => formatDate(tOf(parseUtcDate(date)));

/** The line under the chart: what is live, when it was checked, and where each close came from. Times by `time` (UTC unless the page passes the reader's zone). */
export function statusText(state: LiveState | null, site: { lastDate: string; fetchedAt: string }, time: (ms: number) => string = utcTime): string {
  const siteData = `the site's data (updated ${time(Date.parse(site.fetchedAt))})`;
  if (!state) return `Daily closes to ${day(site.lastDate)} come from ${siteData}. Checking for newer prices…`;
  const checked = `checked ${time(state.checkedAt)}`;
  const live = state.rate ? `Live price ${formatPrice(state.rate.price)} at ${time(state.rate.at)} (Coin Metrics reference rate; ${checked}).` : `Live price unavailable (${checked}).`;
  const newest = state.closes.at(-1)?.[0];
  const closes = newest
    ? `Daily closes to ${day(site.lastDate)} come from ${siteData}, and ${state.closes.length === 1 ? `${day(newest)} was` : `${day(state.closes[0]![0])} to ${day(newest)} were`} fetched live.`
    : `Daily closes to ${day(site.lastDate)} come from ${siteData}.${state.closesOk ? ' There is no newer close yet.' : ''}`;
  return `${live} ${closes}${state.closesOk ? '' : ' The check for newer closes failed.'}`;
}

/**
 * Checks now and then every `everyMs` while the tab is visible; after a failed check the wait doubles, up to
 * 10 minutes. Returns a stop function.
 */
export function startLive(opts: { lastDate: string; onUpdate: (s: LiveState) => void; everyMs?: number; fetchFn?: typeof fetch; doc?: Document }) {
  const every = opts.everyMs ?? 60_000;
  const doc = opts.doc ?? document;
  let wait = every;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** A check in flight: hiding and showing the tab meanwhile must not start a second chain of checks. */
  let running = false;
  let stopped = false;
  const run = async () => {
    timer = undefined;
    running = true;
    const s = await checkLive(opts.lastDate, opts.fetchFn);
    running = false;
    if (stopped) return;
    wait = s.ok ? every : Math.min(wait * 2, 600_000);
    if (doc.visibilityState === 'visible' && timer === undefined) timer = setTimeout(run, wait);
    // The next check is already scheduled, so a page that fails to draw one result still gets the next.
    try {
      opts.onUpdate(s);
    } catch (e) {
      console.error(e);
    }
  };
  const onVisibility = () => {
    if (doc.visibilityState === 'visible' && timer === undefined && !running) void run();
    else if (doc.visibilityState !== 'visible' && timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  doc.addEventListener('visibilitychange', onVisibility);
  if (doc.visibilityState === 'visible') void run();
  return () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
    doc.removeEventListener('visibilitychange', onVisibility);
  };
}

/** [date, open, high, low, close, partial]: one Bitstamp day; `partial` while the day is still trading. */
export type LiveCandle = [string, number, number, number, number, boolean];
const BITSTAMP = 'https://www.bitstamp.net/api/v2/ohlc/btcusd/';
const DAY_MS = 86_400_000;
/** Bitstamp's daily candles after `lastDate` up to today's, which is still forming (at most 1000 days). */
export const candlesUrl = (lastDate: string, now: number) =>
  `${BITSTAMP}?step=86400&limit=${Math.min(1000, Math.max(1, Math.floor((now - Date.parse(`${lastDate}T00:00:00Z`)) / DAY_MS)))}`;

/** Candles dated after `lastDate`, oldest first; a malformed one is dropped. */
export function parseCandles(body: { data?: { ohlc?: Record<string, string>[] } }, lastDate: string, now: number): LiveCandle[] {
  const out: LiveCandle[] = [];
  for (const k of body.data?.ohlc ?? []) {
    const start = Number(k.timestamp) * 1000;
    const date = Number.isFinite(start) ? new Date(start).toISOString().slice(0, 10) : '';
    const [o, h, l, c] = [k.open, k.high, k.low, k.close].map(positive);
    if (date > lastDate && o && h && l && c && h >= Math.max(o, c, l) && l <= Math.min(o, c)) out.push([date, o, h, l, c, start + DAY_MS > now]);
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
