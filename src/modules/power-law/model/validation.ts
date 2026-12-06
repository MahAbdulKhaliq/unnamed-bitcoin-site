import { addDays, tOf, type UtcDate } from '../../../lib/time.ts';
import { bands } from './bands.ts';
import { fit, hasEnoughCycles } from './fit.ts';
import { offsetRange } from './project.ts';
import type { Anchor, Extreme, Params } from './types.ts';

type Kind = Extreme['kind'];

export const ANCHORS = { latest: 'latest', ls: 'ls', 'blend-0.5': { blend: 0.5 } } as const satisfies Record<string, Anchor>;
export type AnchorId = keyof typeof ANCHORS;
const anchorIds = Object.keys(ANCHORS) as AnchorId[];

/** The included extremes after one halving and before the next. Cycle 1 follows the first halving. */
interface Cycle {
  n: number;
  halving: UtcDate;
  tops: Extreme[];
  bottoms: Extreme[];
}

/** One held-out extreme scored against a line fitted without it. logError = ln(actual / line): > 0 means above the line. */
interface Scored {
  cycle: number;
  date: UtcDate;
  status: Extreme['status'];
  actual: number;
}
export interface TopFold extends Scored {
  line: number;
  logError: number;
}
export interface BottomFold extends Scored {
  line: Record<AnchorId, number>;
  logError: Record<AnchorId, number>;
}
export interface Skipped {
  cycle: number;
  reason: string;
}
/** Null when no fold could be scored. */
export interface Summary {
  n: number;
  meanAbsLogError: number | null;
  rmse: number | null;
}
export interface DateError {
  cycle: number;
  kind: Kind;
  status: Extreme['status'];
  actual: UtcDate;
  /** Halving + mean offset of the training cycles. */
  predicted: UtcDate;
  earliest: UtcDate;
  latest: UtcDate;
  /** actual − predicted, in days. */
  errorDays: number;
  inRange: boolean;
}

interface Scheme<F, S> {
  folds: F[];
  skipped: Skipped[];
  summary: S;
}
type Schemes<F, S> = { walkForward: Scheme<F, S>; leaveOneCycleOut: Scheme<F, S> };

export interface ValidationReport {
  anchors: typeof ANCHORS;
  /** Walk-forward fits use only extremes dated before the held-out one; leave-one-cycle-out drops that cycle's tops and bottom. */
  bottom: Schemes<BottomFold, Record<AnchorId, Summary>>;
  /** The top line doesn't depend on the anchor. */
  top: Schemes<TopFold, Summary>;
  dates: Schemes<DateError, Record<Kind, { n: number; meanAbsErrorDays: number | null; inRange: number }>>;
}

function cyclesOf(extremes: readonly Extreme[], halvings: readonly UtcDate[]): Cycle[] {
  const hs = [...halvings].sort();
  return hs.map((halving, i) => {
    const next = hs[i + 1];
    const inCycle = extremes.filter((e) => e.status !== 'excluded' && e.date >= halving && (next === undefined || e.date < next));
    return { n: i + 1, halving, tops: inCycle.filter((e) => e.kind === 'top'), bottoms: inCycle.filter((e) => e.kind === 'bottom') };
  });
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const summarize = (errors: number[]): Summary => {
  const ms = mean(errors.map((e) => e * e));
  return { n: errors.length, meanAbsLogError: mean(errors.map(Math.abs)), rmse: ms === null ? null : Math.sqrt(ms) };
};

/** A training set the fit refuses (too few points, or a top not above fair) is a skipped fold, not a failed report. */
function tryFit(train: Extreme[], anchor: Anchor): Params | string {
  if (!hasEnoughCycles(train)) return 'fewer than 2 tops and 2 bottoms to fit';
  try {
    return fit(train, { anchor });
  } catch (err) {
    if (err instanceof RangeError) return err.message;
    throw err;
  }
}

const scored = (cycle: Cycle, e: Extreme): Scored => ({ cycle: cycle.n, date: e.date, status: e.status, actual: e.price });

function bottomScheme(cycles: Cycle[], trainFor: (c: Cycle) => Extreme[]): Scheme<BottomFold, Record<AnchorId, Summary>> {
  const folds: BottomFold[] = [];
  const skipped: Skipped[] = [];
  for (const c of cycles) {
    const target = c.bottoms.at(-1);
    if (!target) continue;
    const fits = anchorIds.map((id) => [id, tryFit(trainFor(c), ANCHORS[id])] as const);
    const failed = fits.find(([, p]) => typeof p === 'string');
    if (failed) {
      skipped.push({ cycle: c.n, reason: failed[1] as string });
      continue;
    }
    const line = Object.fromEntries(fits.map(([id, p]) => [id, bands(p as Params).bottom(tOf(target.date))])) as Record<AnchorId, number>;
    const logError = Object.fromEntries(anchorIds.map((id) => [id, Math.log(target.price / line[id])])) as Record<AnchorId, number>;
    folds.push({ ...scored(c, target), line, logError });
  }
  const summary = Object.fromEntries(anchorIds.map((id) => [id, summarize(folds.map((f) => f.logError[id]))])) as Record<AnchorId, Summary>;
  return { folds, skipped, summary };
}

function topScheme(cycles: Cycle[], trainFor: (c: Cycle) => Extreme[]): Scheme<TopFold, Summary> {
  const folds: TopFold[] = [];
  const skipped: Skipped[] = [];
  for (const c of cycles) {
    if (c.tops.length === 0) continue;
    const p = tryFit(trainFor(c), 'latest');
    if (typeof p === 'string') {
      skipped.push({ cycle: c.n, reason: p });
      continue;
    }
    for (const top of c.tops) {
      const line = bands(p).top(tOf(top.date));
      folds.push({ ...scored(c, top), line, logError: Math.log(top.price / line) });
    }
  }
  return { folds, skipped, summary: summarize(folds.map((f) => f.logError)) };
}

function dateScheme(cycles: Cycle[], halvings: readonly UtcDate[], trainFor: (c: Cycle) => Extreme[]): Scheme<DateError, ValidationReport['dates']['walkForward']['summary']> {
  const folds: DateError[] = [];
  const skipped: Skipped[] = [];
  for (const c of cycles) {
    for (const kind of ['top', 'bottom'] as const) {
      const target = (kind === 'top' ? c.tops : c.bottoms).at(-1);
      if (!target) continue;
      const train = trainFor(c);
      if (!train.some((e) => e.kind === kind && e.status === 'confirmed')) {
        skipped.push({ cycle: c.n, reason: `no confirmed ${kind} in the training cycles` });
        continue;
      }
      const o = offsetRange(train, halvings, kind);
      const predicted = addDays(c.halving, Math.round(o.mean));
      const earliest = addDays(c.halving, o.min);
      const latest = addDays(c.halving, o.max);
      folds.push({
        cycle: c.n,
        kind,
        status: target.status,
        actual: target.date,
        predicted,
        earliest,
        latest,
        errorDays: tOf(target.date) - tOf(predicted),
        inRange: target.date >= earliest && target.date <= latest,
      });
    }
  }
  const per = (kind: Kind) => {
    const fs = folds.filter((f) => f.kind === kind);
    return { n: fs.length, meanAbsErrorDays: mean(fs.map((f) => Math.abs(f.errorDays))), inRange: fs.filter((f) => f.inRange).length };
  };
  return { folds, skipped, summary: { top: per('top'), bottom: per('bottom') } };
}

/**
 * Out-of-sample checks of the fit (RESEARCH §4): how far each held-out cycle's extremes fell from lines
 * fitted without them, per anchor, and how far halving + mean offset missed their dates.
 */
export function validate(extremes: readonly Extreme[], halvings: readonly UtcDate[]): ValidationReport {
  const cycles = cyclesOf(extremes, halvings);
  const all = (pick: (c: Cycle) => boolean) => cycles.filter(pick).flatMap((c) => [...c.tops, ...c.bottoms]);
  const others = (held: Cycle) => all((c) => c !== held);
  // A cycle's tops come before its bottom, so they are known when forecasting the bottom.
  const beforeBottom = (held: Cycle) => [...all((c) => c.n < held.n), ...held.tops];
  const earlier = (held: Cycle) => all((c) => c.n < held.n);
  return {
    anchors: ANCHORS,
    bottom: { walkForward: bottomScheme(cycles, beforeBottom), leaveOneCycleOut: bottomScheme(cycles, others) },
    top: { walkForward: topScheme(cycles, earlier), leaveOneCycleOut: topScheme(cycles, others) },
    dates: { walkForward: dateScheme(cycles, halvings, earlier), leaveOneCycleOut: dateScheme(cycles, halvings, others) },
  };
}
