import type { BootstrapBand, BtcHalvings, BtcOhlcDaily, BtcUsdDaily, PowerLawBootstrap, PowerLawValidation, PowerLawVintages } from '../../src/lib/data/types.ts';
import { addDays, parseUtcDate, tOf } from '../../src/lib/time.ts';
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

/** Bitstamp's first daily candle. */
export const FIRST_OHLC_DATE = '2011-08-18';

/** Contract checks for btc-ohlc.json beyond its schema: hash, one row a day from the first candle, and candle shape. */
export function checkOhlc(value: unknown): string[] {
  const schema = validateDataset('ohlc', value);
  if (!schema.ok) return schema.errors;
  const { rows, dataHash } = value as BtcOhlcDaily;
  const errors: string[] = [];
  if (dataHash !== sha256(rows)) errors.push('dataHash does not match rows');
  if (rows[0]?.[0] !== FIRST_OHLC_DATE) errors.push(`first date is ${rows[0]?.[0]}, expected ${FIRST_OHLC_DATE}`);
  for (let i = 0; i < rows.length; i++) {
    const [date, o, h, l, c] = rows[i]!;
    if (i > 0) {
      const prev = rows[i - 1]![0];
      if (date <= prev) errors.push(`unsorted or duplicate: ${date} after ${prev}`);
      else if (date !== addDays(parseUtcDate(prev), 1)) errors.push(`gap: ${prev} → ${date}`);
    }
    if (h < Math.max(o, c, l) || l > Math.min(o, c)) errors.push(`bad candle: ${date}`);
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

/**
 * Contract checks for one power-law vintages year file. `after` is the last asOf of the previous year file,
 * so vintages are in strictly increasing asOf order across all files.
 */
export function checkVintages(value: unknown, after?: string): string[] {
  const schema = validateDataset('vintages', value);
  if (!schema.ok) return schema.errors;
  const { year, vintages } = value as PowerLawVintages;
  const errors: string[] = [];
  let prev = after;
  vintages.forEach((v, i) => {
    if (v.asOf.slice(0, 4) !== String(year)) errors.push(`vintages[${i}] asOf ${v.asOf} is not in ${year}`);
    if (prev !== undefined && v.asOf <= prev) errors.push(`vintages[${i}] asOf ${v.asOf} is not after ${prev}`);
    prev = v.asOf;
  });
  return errors;
}

/** Contract checks for validation.json: each summary counts its scheme's folds. */
export function checkValidation(value: unknown): string[] {
  const schema = validateDataset('validation', value);
  if (!schema.ok) return schema.errors;
  const r = value as PowerLawValidation;
  const errors: string[] = [];
  for (const scheme of ['walkForward', 'leaveOneCycleOut'] as const) {
    const bottom = r.bottom[scheme];
    for (const [anchor, s] of Object.entries(bottom.summary)) {
      if (s.n !== bottom.folds.length) errors.push(`bottom.${scheme}.summary.${anchor}.n is ${s.n}, but there are ${bottom.folds.length} folds`);
    }
    const top = r.top[scheme];
    if (top.summary.n !== top.folds.length) errors.push(`top.${scheme}.summary.n is ${top.summary.n}, but there are ${top.folds.length} folds`);
    const dates = r.dates[scheme];
    for (const kind of ['top', 'bottom'] as const) {
      const n = dates.folds.filter((f) => f.kind === kind).length;
      if (dates.summary[kind].n !== n) errors.push(`dates.${scheme}.summary.${kind}.n is ${dates.summary[kind].n}, but there are ${n} folds`);
    }
  }
  return errors;
}

/** Contract checks for bootstrap.json: ordered bands, dates matching t in increasing order, and consistent draw counts. */
export function checkBootstrap(value: unknown): string[] {
  const schema = validateDataset('bootstrap', value);
  if (!schema.ok) return schema.errors;
  const { draws, params, points } = value as PowerLawBootstrap;
  const errors: string[] = [];
  const ordered = (where: string, [p5, p50, p95]: BootstrapBand) => {
    if (!(p5 <= p50 && p50 <= p95)) errors.push(`${where} is not ordered p5 <= p50 <= p95: [${p5}, ${p50}, ${p95}]`);
  };
  for (const [k, band] of Object.entries(params ?? {})) ordered(`params.${k}`, band);
  points.forEach((pt, i) => {
    for (const line of ['fair', 'top', 'bottom'] as const) ordered(`points[${i}].${line}`, pt[line]);
    if (pt.t !== tOf(parseUtcDate(pt.date))) errors.push(`points[${i}] t ${pt.t} does not match ${pt.date}`);
    if (i > 0 && pt.t <= points[i - 1]!.t) errors.push(`points[${i}] ${pt.date} is not after ${points[i - 1]!.date}`);
  });
  if (params === null && points.length > 0) errors.push('points exist although no draw was fitted');
  if (draws.invalid + draws.divergent > draws.total) errors.push(`invalid (${draws.invalid}) + divergent (${draws.divergent}) exceed total (${draws.total})`);
  if (draws.invalidShare !== draws.invalid / draws.total) errors.push(`invalidShare ${draws.invalidShare} != ${draws.invalid}/${draws.total}`);
  return errors;
}
