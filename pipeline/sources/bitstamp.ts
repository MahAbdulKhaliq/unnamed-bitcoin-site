import { parseUtcDate, type UtcDate } from '../../src/lib/time.ts';
import type { Http } from './http.ts';

export interface DailyQuote {
  date: UtcDate;
  close: number;
  /** Intraday low; null on zero-volume days, whose candle just repeats the previous close. */
  low: number | null;
}

const DAY_S = 86_400;
const PAGE = 1000;

interface Candle {
  timestamp: string;
  low: string;
  close: string;
  volume: string;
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
      const close = Number(c.close);
      const low = Number(c.volume) > 0 ? Number(c.low) : null;
      if (!(close > 0) || (low !== null && !(low > 0))) throw new Error(`Bitstamp: bad candle at ${c.timestamp}`);
      out.push({ date: parseUtcDate(new Date(ts * 1000).toISOString().slice(0, 10)), close, low });
    }
    start = Number(candles.at(-1)!.timestamp) + DAY_S;
  }
  return out;
}
