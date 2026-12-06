import type { BtcHalvings, HalvingBlock, HalvingForecast } from '../../src/lib/data/types.ts';
import type { UtcDate } from '../../src/lib/time.ts';
import { readJson, sha256, writeData } from '../json-file.ts';
import { validateDataset } from '../schema.ts';
import type { Http } from '../sources/http.ts';
import { MEMPOOL_API, blockAtHeight, blockAtTime, type Block } from '../sources/mempool.ts';

export const HALVING_INTERVAL = 210_000;
/** About one year of blocks (26 difficulty periods); RESEARCH §2's "last year" rate. */
export const WINDOW_BLOCKS = 52_416;
const RANGE_FRACTION = 0.03;
const RANGE_MIN_DAYS = 7;
const DAY_S = 86_400;
/** How old a kept halvings forecast may get before a halvings failure fails the run. */
export const MAX_KEPT_DAYS = 7;

const dateOfTs = (unixSeconds: number) => new Date(unixSeconds * 1000).toISOString().slice(0, 10);

/** Next `count` halvings projected from the anchor block at the block time observed over the window before it. */
export function forecastHalvings(anchor: Block, windowStart: Block, count = 3): HalvingForecast {
  const blocks = anchor.height - windowStart.height;
  const blockTimeSeconds = (anchor.timestamp - windowStart.timestamp) / blocks;
  const first = (Math.floor(anchor.height / HALVING_INTERVAL) + 1) * HALVING_INTERVAL;
  const next = Array.from({ length: count }, (_, i) => {
    const height = first + i * HALVING_INTERVAL;
    const ts = anchor.timestamp + (height - anchor.height) * blockTimeSeconds;
    const rangeDays = Math.max(RANGE_MIN_DAYS, Math.round((RANGE_FRACTION * (ts - anchor.timestamp)) / DAY_S));
    return { height, date: dateOfTs(ts), earliest: dateOfTs(ts - rangeDays * DAY_S), latest: dateOfTs(ts + rangeDays * DAY_S) };
  });
  return {
    anchor: { height: anchor.height, timestamp: anchor.timestamp, date: dateOfTs(anchor.timestamp) },
    windowBlocks: blocks,
    blockTimeSeconds: Math.round(blockTimeSeconds * 1000) / 1000,
    rangeRule: `±${RANGE_FRACTION * 100}% of the time remaining, minimum ${RANGE_MIN_DAYS} days`,
    next,
  };
}

/** Fetch past halving blocks (reusing stored ones) and today's forecast; write data/chain/halvings.json if it changed. */
export async function updateHalvings(opts: { path: string; today: UtcDate; now: Date; http: Http }): Promise<{ changed: boolean; file: BtcHalvings }> {
  const { path, today, now, http } = opts;
  const current = readJson(path) as BtcHalvings | undefined;
  if (current) {
    const v = validateDataset('halvings', current);
    if (!v.ok) throw new Error(`Stored ${path} is invalid: ${v.errors.join('; ')}`);
  }

  const anchor = await blockAtTime(http, Date.parse(`${today}T00:00:00Z`) / 1000);
  const windowStart = await blockAtHeight(http, anchor.height - WINDOW_BLOCKS);

  const stored = new Map((current?.past ?? []).map((b) => [b.height, b]));
  const past: HalvingBlock[] = [];
  for (let height = HALVING_INTERVAL; height <= anchor.height; height += HALVING_INTERVAL) {
    const b = stored.get(height) ?? (await blockAtHeight(http, height));
    past.push({ height, hash: b.hash, timestamp: b.timestamp, date: dateOfTs(b.timestamp) });
  }

  const estimate = forecastHalvings(anchor, windowStart);
  const dataHash = sha256({ past, estimate });
  if (current?.dataHash === dataHash) return { changed: false, file: current };

  const file: BtcHalvings = {
    schemaVersion: 1,
    dataset: 'btc-halvings',
    source: { name: 'mempool.space', url: MEMPOOL_API },
    fetchedAt: now.toISOString(),
    dataHash,
    past,
    estimate,
  };
  const v = validateDataset('halvings', file);
  if (!v.ok) throw new Error(`Refusing to write an invalid halvings file: ${v.errors.join('; ')}`);
  return { changed: writeData(path, file), file };
}

/**
 * updateHalvings, but a source failure keeps the stored file and returns a warning instead of failing the run:
 * past halvings are fixed and the forecast moves by hours a day, so stale halvings must not hold back new prices.
 * With no valid stored file, or one whose forecast is more than MAX_KEPT_DAYS old, the error stands, so a long
 * outage (or a changed API) fails the run and is reported instead of hiding in warnings.
 */
export async function updateHalvingsOrKeep(opts: Parameters<typeof updateHalvings>[0]): Promise<{ changed: boolean; file: BtcHalvings; warning?: string }> {
  try {
    return await updateHalvings(opts);
  } catch (err) {
    const stored = readJson(opts.path) as BtcHalvings | undefined;
    if (!stored || !validateDataset('halvings', stored).ok) throw err;
    const age = (opts.now.getTime() / 1000 - stored.estimate.anchor.timestamp) / DAY_S;
    if (age > MAX_KEPT_DAYS) throw new Error(`halvings not updated for ${Math.floor(age)} days (limit ${MAX_KEPT_DAYS}): ${String(err)}`);
    return { changed: false, file: stored, warning: `halvings not updated, kept the stored file: ${String(err)}` };
  }
}
