import { addDays, parseUtcDate, type UtcDate } from '../../src/lib/time.ts';
import type { BtcUsdDaily, PriceRow } from '../../src/lib/data/types.ts';
import type { DailyQuote } from '../sources/bitstamp.ts';
import type { DailyClose } from '../sources/coinmetrics.ts';
import { readJson, sha256, writeData } from '../json-file.ts';
import { validateDataset } from '../schema.ts';

/** Coin Metrics vs Bitstamp, or a Coin Metrics revision vs the stored close: a larger change is flagged. */
export const CROSS_CHECK_LIMIT = 0.03;
/** Bitstamp's first daily candle; also the backfill start for lows. */
export const BITSTAMP_START = parseUtcDate('2011-08-18');
const RECENT_DAYS = 30;

export const PRICE_SOURCES: BtcUsdDaily['sources'] = [
  { id: 'cm', name: 'Coin Metrics Community API, PriceUSD', url: 'https://community-api.coinmetrics.io/v4', licence: 'CC BY-NC 4.0' },
  { id: 'bitstamp', name: 'Bitstamp OHLC (daily low; close when Coin Metrics lacks a day)', url: 'https://www.bitstamp.net/api/v2/ohlc/btcusd/', licence: 'Bitstamp API terms' },
];

export type CrossCheckFlag =
  | { kind: 'sources'; date: UtcDate; coinmetrics: number; bitstamp: number }
  | { kind: 'revision'; date: UtcDate; stored: number; revised: number };

const describeFlag = (f: CrossCheckFlag) =>
  f.kind === 'sources' ? `${f.date}: Coin Metrics ${f.coinmetrics} vs Bitstamp ${f.bitstamp}` : `${f.date}: revised from ${f.stored} to ${f.revised}`;
const differs = (a: number, b: number) => Math.abs(a / b - 1) > CROSS_CHECK_LIMIT;

/**
 * Combine the stored rows with fresh fetches.
 * - close: Coin Metrics when it has the day; else keep a stored Coin Metrics close (an outage
 *   must not overwrite it); else Bitstamp's close, marked `bitstamp`.
 * - low: Bitstamp's, when Bitstamp returned the day; else the stored one.
 * Days on or after `checkFrom` that are new or still Bitstamp-sourced are cross-checked;
 * confirmed history, and history arriving in a first backfill, is not re-judged against Bitstamp.
 * A stored Coin Metrics close that Coin Metrics revises by more than the limit is flagged, however old.
 */
export function mergePrices(
  existing: readonly PriceRow[],
  cm: readonly DailyClose[],
  bs: readonly DailyQuote[],
  { allow = new Set<string>(), checkFrom = '' }: { allow?: ReadonlySet<string> | undefined; checkFrom?: string } = {},
) {
  const stored = new Map(existing.map((r) => [r[0], r]));
  const cmBy = new Map(cm.map((q) => [q.date as string, q.close]));
  const bsBy = new Map(bs.map((q) => [q.date as string, q]));
  const dates = [...new Set([...stored.keys(), ...cmBy.keys(), ...bsBy.keys()])].sort();

  const rows: PriceRow[] = [];
  const flags: CrossCheckFlag[] = [];
  for (const date of dates) {
    const old = stored.get(date);
    const c = cmBy.get(date);
    const b = bsBy.get(date);
    const low = b ? b.low : (old?.[2] ?? null);
    if (c !== undefined) rows.push([date, c, low, 'cm']);
    else if (old?.[3] === 'cm' || (old && !b)) rows.push([date, old[1], low, old[3]]);
    else rows.push([date, b!.close, low, 'bitstamp']);

    if (c === undefined || allow.has(date)) continue;
    if (old?.[3] === 'cm') {
      if (differs(c, old[1])) flags.push({ kind: 'revision', date: parseUtcDate(date), stored: old[1], revised: c });
    } else if (date >= checkFrom && b && differs(c, b.close)) {
      flags.push({ kind: 'sources', date: parseUtcDate(date), coinmetrics: c, bitstamp: b.close });
    }
  }
  return { rows, flags };
}

export interface PriceSourcesIO {
  coinmetrics: (today: UtcDate) => Promise<DailyClose[]>;
  bitstamp: (from: UtcDate, today: UtcDate) => Promise<DailyQuote[]>;
}

export interface UpdatePricesResult {
  changed: boolean;
  rows: number;
  bitstampRows: number;
  warnings: string[];
}

/** Fetch, merge and write data/prices/btc-usd.json. Re-running with the same upstream data writes nothing. */
export async function updatePrices(opts: { path: string; today: UtcDate; now: Date; io: PriceSourcesIO; allow?: ReadonlySet<string> }): Promise<UpdatePricesResult> {
  const { path, today, now, io } = opts;
  const current = readJson(path) as BtcUsdDaily | undefined;
  if (current) {
    const v = validateDataset('prices', current);
    if (!v.ok) throw new Error(`Stored ${path} is invalid: ${v.errors.join('; ')}`);
  }
  const existing = current?.rows ?? [];
  const hasLows = existing.some((r) => r[2] !== null);
  const recent = addDays(today, -RECENT_DAYS);
  const bsFrom = hasLows ? recent : BITSTAMP_START;

  const warnings: string[] = [];
  const orNull = async <T>(name: string, p: Promise<T>): Promise<T | null> => {
    try {
      return await p;
    } catch (err) {
      warnings.push(`${name} failed: ${String(err)}`);
      return null;
    }
  };
  const [cm, bs] = await Promise.all([orNull('Coin Metrics', io.coinmetrics(today)), orNull('Bitstamp', io.bitstamp(bsFrom, today))]);
  if (!cm && !bs) throw new Error(`All price sources failed:\n${warnings.join('\n')}`);

  const { rows, flags } = mergePrices(existing, cm ?? [], bs ?? [], { allow: opts.allow, checkFrom: recent });
  if (flags.length) {
    throw new Error(`Cross-check failed (change >${CROSS_CHECK_LIMIT * 100}%):\n${flags.map(describeFlag).join('\n')}`);
  }

  const dataHash = sha256(rows);
  const bitstampRows = rows.filter((r) => r[3] === 'bitstamp').length;
  if (current?.dataHash === dataHash) return { changed: false, rows: rows.length, bitstampRows, warnings };

  const file: BtcUsdDaily = {
    schemaVersion: 1,
    dataset: 'btc-usd-daily',
    cutoff: 'close = price at 00:00 UTC after the date',
    sources: PRICE_SOURCES,
    fetchedAt: now.toISOString(),
    dataHash,
    columns: ['date', 'close', 'low', 'src'],
    rows,
  };
  const v = validateDataset('prices', file);
  if (!v.ok) throw new Error(`Refusing to write an invalid price file: ${v.errors.slice(0, 5).join('; ')}`);
  return { changed: writeData(path, file), rows: rows.length, bitstampRows, warnings };
}
