import type { PriceRow } from '../../../lib/data/types.ts';
import { addDays, parseUtcDate, type UtcDate } from '../../../lib/time.ts';
import type { Extreme } from './types.ts';

type Kind = Extreme['kind'];
interface ManualEntry {
  kind: Kind;
  date: string;
  reason: string;
}

/** `config/extremes.json`: windows in days after each halving, plus manual overrides and exclusions. */
export interface ExtremesConfig {
  windows: Record<Kind, number[]>;
  overrides: ManualEntry[];
  exclusions: ManualEntry[];
}

const pick = (rows: PriceRow[], value: (r: PriceRow) => number, better: (a: number, b: number) => boolean) =>
  rows.reduce((best, r) => (better(value(r), value(best)) ? r : best));

/**
 * Find each cycle's top and bottom using only prices up to `asOf`.
 * - Top: the highest close in the top window. Bottom: the lowest close in the bottom window.
 * - While a window is still open its extreme is `provisional`; an open bottom window uses the
 *   lowest Bitstamp intraday low so far (`basis: 'intraday'`), as the prototype's $40,800 did.
 * - Overrides add a top or bottom at that day's close; exclusions mark one `excluded`. On a day a
 *   window already picked, either one changes that extreme's source or status and keeps its price
 *   and basis (a provisional intraday low stays intraday). Entries dated after `asOf` are not shown yet.
 */
export function detectExtremes(prices: readonly PriceRow[], halvings: readonly UtcDate[], cfg: ExtremesConfig, asOf: UtcDate): Extreme[] {
  const rows = prices.filter((r) => r[0] <= asOf);
  const closeOn = new Map(rows.map((r) => [r[0], r[1]]));
  const windows = halvings.flatMap((h) =>
    (['top', 'bottom'] as const).map((kind) => ({ kind, from: addDays(h, cfg.windows[kind][0]!), to: addDays(h, cfg.windows[kind][1]!) })),
  );
  const statusOn = (kind: Kind, date: string): Extreme['status'] => {
    const w = windows.find((x) => x.kind === kind && x.from <= date && date <= x.to);
    return w && asOf < w.to ? 'provisional' : 'confirmed';
  };

  const found: Extreme[] = [];
  for (const { kind, from, to } of windows) {
    const days = rows.filter((r) => r[0] >= from && r[0] <= to);
    if (days.length === 0) continue;
    if (kind === 'bottom' && asOf < to) {
      const r = pick(days, (x) => x[2] ?? x[1], (a, b) => a < b);
      found.push({ kind, date: parseUtcDate(r[0]), price: r[2] ?? r[1], basis: r[2] === null ? 'close' : 'intraday', status: 'provisional', source: 'detected' });
    } else {
      const r = pick(days, (x) => x[1], kind === 'top' ? (a, b) => a > b : (a, b) => a < b);
      found.push({ kind, date: parseUtcDate(r[0]), price: r[1], basis: 'close', status: statusOn(kind, r[0]), source: 'detected' });
    }
  }

  const due = (entries: ManualEntry[]) => entries.filter((e) => e.date <= asOf && closeOn.has(e.date));
  for (const o of due(cfg.overrides)) {
    const hit = found.find((e) => e.kind === o.kind && e.date === o.date);
    if (hit) hit.source = 'override';
    else found.push({ kind: o.kind, date: parseUtcDate(o.date), price: closeOn.get(o.date)!, basis: 'close', status: statusOn(o.kind, o.date), source: 'override' });
  }
  for (const x of due(cfg.exclusions)) {
    const hit = found.find((e) => e.kind === x.kind && e.date === x.date);
    if (hit) hit.status = 'excluded';
    else found.push({ kind: x.kind, date: parseUtcDate(x.date), price: closeOn.get(x.date)!, basis: 'close', status: 'excluded', source: 'override' });
  }
  return found.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
