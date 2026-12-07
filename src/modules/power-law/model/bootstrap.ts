import { bootstrap } from '../../../lib/stats/bootstrap.ts';
import { quantiles } from '../../../lib/stats/quantile.ts';
import { seededRng } from '../../../lib/stats/rng.ts';
import { tOf, type UtcDate } from '../../../lib/time.ts';
import { bands } from './bands.ts';
import { cyclesOf, type Cycle } from './cycles.ts';
import { fit } from './fit.ts';
import type { Extreme, FitParams } from './types.ts';

export const QUANTILES = [0.05, 0.5, 0.95] as const;
type Band = [p5: number, p50: number, p95: number];

export interface BootstrapOptions {
  draws: number;
  seed: number;
  /** Dates to evaluate the three lines at. */
  dates: readonly UtcDate[];
}

export interface BootstrapReport {
  method: { scheme: 'cycle'; anchor: 'latest'; draws: number; seed: number; quantiles: typeof QUANTILES };
  /**
   * invalid: draws the fit can't use (fewer than 2 distinct tops or bottoms, or a top not above fair); left out.
   * divergent: fitted draws with a gap exponent ≤ 0, whose band widens instead of converging; kept, but counted.
   */
  draws: { total: number; invalid: number; invalidShare: number | null; divergent: number; divergentShare: number | null };
  /** Null, with no points, when no draw could be fitted. */
  params: Record<keyof FitParams, Band> | null;
  points: { date: UtcDate; t: number; fair: Band; top: Band; bottom: Band }[];
}

const distinct = (es: Extreme[]) => new Set(es.map((e) => e.date)).size;

/** One draw: the fit to a resample of whole cycles (a cycle's two tops stay together), or undefined if it can't be fitted. */
function fitDraw(sample: Cycle[]): FitParams | undefined {
  const tops = sample.flatMap((c) => c.tops);
  const bottoms = sample.flatMap((c) => c.bottoms);
  if (distinct(tops) < 2 || distinct(bottoms) < 2) return undefined;
  try {
    const p = fit([...tops, ...bottoms], { anchor: 'latest' });
    return Object.values(p).every(Number.isFinite) ? p : undefined;
  } catch (err) {
    if (err instanceof RangeError) return undefined;
    throw err;
  }
}

const band = (xs: number[]): Band => quantiles(xs, QUANTILES) as Band;

/** Cycle bootstrap of the fit (RESEARCH §5): percentile bands for each line, and how many draws were unusable. */
export function bootstrapBands(extremes: readonly Extreme[], halvings: readonly UtcDate[], { draws, seed, dates }: BootstrapOptions): BootstrapReport {
  const cycles = cyclesOf(extremes, halvings).filter((c) => c.tops.length + c.bottoms.length > 0);
  const results = bootstrap(cycles, draws, seededRng(seed), fitDraw);
  const fits = results.filter((p): p is FitParams => p !== undefined);
  const invalid = draws - fits.length;
  const divergent = fits.filter((p) => p.topP <= 0 || p.botP <= 0).length;
  const lines = fits.map(bands);
  const keys = Object.keys(fits[0] ?? {}) as (keyof FitParams)[];
  const share = (n: number) => (draws > 0 ? n / draws : null);
  return {
    method: { scheme: 'cycle', anchor: 'latest', draws, seed, quantiles: QUANTILES },
    draws: { total: draws, invalid, invalidShare: share(invalid), divergent, divergentShare: share(divergent) },
    params: fits.length === 0 ? null : Object.fromEntries(keys.map((k) => [k, band(fits.map((p) => p[k]))])) as Record<keyof FitParams, Band>,
    points: fits.length === 0 ? [] : dates.map((date) => {
      const t = tOf(date);
      return { date, t, fair: band(lines.map((l) => l.fair(t))), top: band(lines.map((l) => l.top(t))), bottom: band(lines.map((l) => l.bottom(t))) };
    }),
  };
}
