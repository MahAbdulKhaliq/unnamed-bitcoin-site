// The power-law page's live parts: the status line under the chart, and Bitstamp's newer candles. The feed itself is src/lib/live.ts.
import { formatDate, formatPrice } from '../../../lib/chart/format.ts';
import { positive, tAtMs, type LiveState } from '../../../lib/live.ts';
import { parseUtcDate, tOf } from '../../../lib/time.ts';
import type { StandingInput } from '../model/standing.ts';

/** The prices the chart and the readout share: the committed closes, then those fetched live after them, and the live
 * rate when it is newer than the last close (t is fractional: the time of day). */
export interface PriceSeries {
  prices: [number, number][];
  live: { at: number; t: number; price: number } | null;
}

export function priceSeries(committed: [number, number][], closes: [string, number][], rate: LiveState['rate']): PriceSeries {
  const lastT = committed.at(-1)![0];
  const newer = closes.map(([d, v]): [number, number] => [tOf(parseUtcDate(d)), v]).filter(([t]) => t > lastT);
  const prices = [...committed, ...newer];
  const live = rate && { ...rate, t: tAtMs(rate.at) };
  return { prices, live: live && live.t > prices.at(-1)![0] ? live : null };
}

/** What "Where Bitcoin stands" ranks: the live price when there is one, else the last close. */
export function nowOf({ prices, live }: PriceSeries): StandingInput['now'] {
  const [t, price] = prices.at(-1)!;
  return live ? { t: live.t, price: live.price, source: 'live' } : { t, price, source: 'close' };
}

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
