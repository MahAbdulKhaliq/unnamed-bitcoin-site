import { addDays, parseUtcDate, type UtcDate } from '../../src/lib/time.ts';
import type { BtcOhlcDaily, OhlcRow } from '../../src/lib/data/types.ts';
import type { DailyQuote } from '../sources/bitstamp.ts';
import { readJson, sha256, writeData } from '../json-file.ts';
import { validateDataset } from '../schema.ts';
import { RECENT_DAYS } from './update-prices.ts';
import { checkOhlc, FIRST_OHLC_DATE } from './validate.ts';

/** Bitstamp's first daily candle: where a first run starts. */
export const BITSTAMP_START = parseUtcDate(FIRST_OHLC_DATE);
export const OHLC_SOURCE: BtcOhlcDaily['source'] = { name: 'Bitstamp OHLC, BTC/USD daily', url: 'https://www.bitstamp.net/api/v2/ohlc/btcusd/', licence: 'Bitstamp API terms' };

/** Stored candles with fresh ones laid over them, by date. */
export function mergeOhlc(existing: readonly OhlcRow[], fresh: readonly DailyQuote[]): OhlcRow[] {
  const by = new Map(existing.map((r) => [r[0], r]));
  for (const q of fresh) by.set(q.date, [q.date, q.open, q.high, q.low, q.close]);
  return [...by.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/**
 * Fetches and writes data/prices/btc-ohlc.json: the whole history on a first run, then the last 30 days laid over
 * the stored candles, reaching further back when the file stopped earlier, so a long pause catches up instead of
 * leaving a gap. Re-running with the same upstream data writes nothing.
 */
export async function updateOhlc(opts: { path: string; today: UtcDate; now: Date; bitstamp: (from: UtcDate, today: UtcDate) => Promise<DailyQuote[]> }) {
  const current = readJson(opts.path) as BtcOhlcDaily | undefined;
  if (current) {
    const v = validateDataset('ohlc', current);
    if (!v.ok) throw new Error(`Stored ${opts.path} is invalid: ${v.errors.join('; ')}`);
  }
  const recent = addDays(opts.today, -RECENT_DAYS);
  const resume = current?.rows.length ? addDays(parseUtcDate(current.rows.at(-1)![0]), 1) : BITSTAMP_START;
  const from = resume < recent ? resume : recent;
  const rows = mergeOhlc(current?.rows ?? [], await opts.bitstamp(from, opts.today));
  const dataHash = sha256(rows);
  if (current?.dataHash === dataHash) return { changed: false, rows: rows.length };
  const file: BtcOhlcDaily = {
    schemaVersion: 1,
    dataset: 'btc-ohlc-daily',
    source: OHLC_SOURCE,
    fetchedAt: opts.now.toISOString(),
    dataHash,
    columns: ['date', 'open', 'high', 'low', 'close'],
    rows,
  };
  const errors = checkOhlc(file);
  if (errors.length) throw new Error(`Refusing to write an invalid OHLC file: ${errors.slice(0, 5).join('; ')}`);
  return { changed: writeData(opts.path, file), rows: rows.length };
}

/** A failed OHLC update keeps the stored file and only warns: the candles are optional, the closes are not. */
export async function updateOhlcOrKeep(opts: Parameters<typeof updateOhlc>[0]): Promise<{ changed: boolean; rows: number; warning?: string }> {
  try {
    return await updateOhlc(opts);
  } catch (err) {
    return { changed: false, rows: 0, warning: `OHLC update failed, kept the stored file: ${String(err)}` };
  }
}

