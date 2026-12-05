import { parseUtcDate, type UtcDate } from '../../src/lib/time.ts';
import type { Http } from './http.ts';

export interface DailyClose {
  date: UtcDate;
  close: number;
}

export const COINMETRICS_URL =
  'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=PriceUSD&frequency=1d&page_size=10000&start_time=2010-01-01';

interface Page {
  data: { time: string; PriceUSD?: string }[];
  next_page_url?: string;
}

/** Full daily PriceUSD history, ascending, without days on or after `today` (unfinished). */
export async function fetchCoinMetrics(http: Http, today: UtcDate): Promise<DailyClose[]> {
  const byDate = new Map<UtcDate, number>();
  for (let url: string | undefined = COINMETRICS_URL; url; ) {
    const page = (await http.json(url)) as Page;
    for (const row of page.data) {
      if (row.PriceUSD === undefined) continue;
      const date = parseUtcDate(row.time.slice(0, 10));
      const close = Number(row.PriceUSD);
      if (!(close > 0)) throw new Error(`Coin Metrics: bad PriceUSD ${JSON.stringify(row.PriceUSD)} on ${date}`);
      if (date < today) byDate.set(date, close);
    }
    url = page.next_page_url;
  }
  return [...byDate].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, close]) => ({ date, close }));
}
