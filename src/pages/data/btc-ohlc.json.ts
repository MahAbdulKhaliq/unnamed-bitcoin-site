// /data/btc-ohlc.json: Bitstamp's daily candles for the power-law chart's candle view, fetched only when it is switched on.
import ohlcJson from '../../../data/prices/btc-ohlc.json';
import type { BtcOhlcDaily } from '../../lib/data/types.ts';

export function GET() {
  const { fetchedAt, columns, rows } = ohlcJson as BtcOhlcDaily;
  return new Response(JSON.stringify({ fetchedAt, columns, rows }), { headers: { 'content-type': 'application/json' } });
}
