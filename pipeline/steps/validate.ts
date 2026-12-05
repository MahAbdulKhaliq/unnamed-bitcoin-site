import type { BtcHalvings, BtcUsdDaily } from '../../src/lib/data/types.ts';
import { addDays, parseUtcDate } from '../../src/lib/time.ts';
import { sha256 } from '../json-file.ts';
import { validateDataset } from '../schema.ts';

export const FIRST_PRICE_DATE = '2010-07-18';
/** A day whose log return exceeds this and reverses by more than this the next day is a spike. */
const SPIKE_LOG_RETURN = 0.2;
/** Real thin-market moves in Coin Metrics history (RESEARCH §1). */
export const SPIKE_ALLOW: ReadonlySet<string> = new Set(['2011-06-11', '2012-08-19', '2013-04-09', '2013-04-11', '2013-12-18']);

/** Contract checks for btc-usd.json beyond its schema. Returns one message per problem; empty means valid. */
export function checkPrices(value: unknown, allow: ReadonlySet<string> = SPIKE_ALLOW): string[] {
  const schema = validateDataset('prices', value);
  if (!schema.ok) return schema.errors;
  const { rows, dataHash } = value as BtcUsdDaily;

  const errors: string[] = [];
  if (dataHash !== sha256(rows)) errors.push('dataHash does not match rows');
  if (rows[0]?.[0] !== FIRST_PRICE_DATE) errors.push(`first date is ${rows[0]?.[0]}, expected ${FIRST_PRICE_DATE}`);

  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1]![0];
    const date = rows[i]![0];
    if (date === prev) errors.push(`duplicate: ${date}`);
    else if (date < prev) errors.push(`unsorted: ${date} after ${prev}`);
    else if (date !== addDays(parseUtcDate(prev), 1)) errors.push(`gap: ${prev} → ${date}`);
  }

  for (let i = 1; i < rows.length - 1; i++) {
    const [a, b, c] = [rows[i - 1]![1], rows[i]![1], rows[i + 1]![1]];
    const r1 = Math.log(b / a);
    const r2 = Math.log(c / b);
    const date = rows[i]![0];
    if (Math.abs(r1) > SPIKE_LOG_RETURN && Math.abs(r2) > SPIKE_LOG_RETURN && Math.sign(r1) !== Math.sign(r2) && !allow.has(date)) {
      errors.push(`spike: ${date} (${a} → ${b} → ${c})`);
    }
  }
  return errors;
}

/** Contract checks for halvings.json beyond its schema. */
export function checkHalvings(value: unknown): string[] {
  const schema = validateDataset('halvings', value);
  if (!schema.ok) return schema.errors;
  const { past, estimate, dataHash } = value as BtcHalvings;

  const errors: string[] = [];
  if (dataHash !== sha256({ past, estimate })) errors.push('dataHash does not match past and estimate');
  past.forEach((b, i) => {
    if (b.height !== (i + 1) * 210_000) errors.push(`past[${i}] is height ${b.height}, expected ${(i + 1) * 210_000}`);
    if (b.date !== new Date(b.timestamp * 1000).toISOString().slice(0, 10)) errors.push(`past[${i}] date ${b.date} does not match its timestamp (${b.timestamp})`);
  });
  estimate.next.forEach((n, i) => {
    if (!(n.earliest <= n.date && n.date <= n.latest)) errors.push(`next[${i}] range ${n.earliest}…${n.latest} does not contain ${n.date}`);
  });
  const lastPast = past.at(-1)?.height ?? 0;
  if (estimate.next[0]?.height !== lastPast + 210_000) errors.push(`first estimate is height ${estimate.next[0]?.height}, expected ${lastPast + 210_000}`);
  return errors;
}
