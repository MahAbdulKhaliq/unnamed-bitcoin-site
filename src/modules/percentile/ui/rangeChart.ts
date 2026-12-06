// Layout for the percentile range charts: each row's p5–p95 and p25–p75 spans and median, plus the latest value
// and an optional reference, as percentages along one shared log-scale track. The page draws them with HTML and CSS.
import { logTicks } from '../../../lib/chart/logTicks.ts';

export interface RangeInput {
  label: string;
  /** p5, p25, p50, p75, p95. */
  bands: readonly number[];
}

export interface RangeRow {
  label: string;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
}

/** `pad` widens the domain by that share of its log span on each side. */
export function rangeChart(rows: readonly RangeInput[], { latest, reference, pad = 0.04 }: { latest: number; reference?: number; pad?: number }) {
  const all = [...rows.flatMap((r) => [r.bands[0]!, r.bands[4]!]), latest, ...(reference === undefined ? [] : [reference])];
  const [l0, l1] = [Math.log(Math.min(...all)), Math.log(Math.max(...all))];
  const span = l1 - l0 || 1;
  const lo = l0 - span * pad;
  const hi = l1 + span * pad;
  const x = (v: number) => ((Math.log(v) - lo) / (hi - lo)) * 100;
  return {
    x,
    rows: rows.map((r): RangeRow => {
      const [p5, p25, p50, p75, p95] = r.bands.map(x) as [number, number, number, number, number];
      return { label: r.label, p5, p25, p50, p75, p95 };
    }),
    latest: x(latest),
    reference: reference === undefined ? undefined : x(reference),
    ticks: logTicks(Math.exp(lo), Math.exp(hi)).map((v) => ({ value: v, x: x(v) })),
  };
}
