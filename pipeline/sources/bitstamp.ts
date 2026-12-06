import { parseUtcDate, type UtcDate } from '../../src/lib/time.ts';
import type { Http } from './http.ts';

/** One UTC day's candle. A zero-volume day repeats the previous close in all four prices. */
export interface DailyQuote {
  date: UtcDate;
  open: number;
  high: number;
  low: number;
  close: number;
}

const DAY_S = 86_400;
const PAGE = 1000;

interface Candle {
  timestamp: string;
  open: string;
  high: string;
  low: string;
  close: string;
}

/** Daily BTC/USD candles from `from` up to (not including) the unfinished `today`, ascending. */
export async function fetchBitstamp(http: Http, from: UtcDate, today: UtcDate): Promise<DailyQuote[]> {
  const out: DailyQuote[] = [];
  const end = Date.parse(`${today}T00:00:00Z`) / 1000;
  for (let start = Date.parse(`${from}T00:00:00Z`) / 1000; start < end; ) {
    const body = (await http.json(`https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=${DAY_S}&limit=${PAGE}&start=${start}`)) as {
      data: { ohlc: Candle[] };
    };
    const candles = body.data.ohlc;
    if (candles.length === 0) break;
    for (const c of candles) {
      const ts = Number(c.timestamp);
      if (ts >= end) continue;
      const [open, high, low, close] = [c.open, c.high, c.low, c.close].map(Number) as [number, number, number, number];
      if (![open, high, low, close].every((v) => v > 0) || high < Math.max(open, close, low) || low > Math.min(open, close)) throw new Error(`Bitstamp: bad candle at ${c.timestamp}`);
      out.push({ date: parseUtcDate(new Date(ts * 1000).toISOString().slice(0, 10)), open, high, low, close });
    }
    start = Number(candles.at(-1)!.timestamp) + DAY_S;
  }
  return out;
}
