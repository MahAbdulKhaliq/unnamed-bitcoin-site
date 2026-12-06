/** The p-quantiles (each 0…1) of `values`, interpolating linearly between order statistics. Sorts once. */
export function quantiles(values: readonly number[], ps: readonly number[]): number[] {
  const s = Float64Array.from(values).sort();
  return ps.map((p) => {
    const h = (s.length - 1) * p;
    const lo = Math.floor(h);
    return s[lo]! + (h - lo) * (s[Math.min(lo + 1, s.length - 1)]! - s[lo]!);
  });
}

/** The p-quantile (0…1) of `values`, interpolating linearly between order statistics. */
export const quantile = (values: readonly number[], p: number): number => quantiles(values, [p])[0]!;

/**
 * Linear quantile regression of y on x at quantile tau.
 * For a fixed slope the best intercept is a tau-quantile of the residuals, and the remaining
 * check loss is convex in the slope, so a golden-section search over [lo, hi] finds the optimum.
 */
export function quantileRegression(x: readonly number[], y: readonly number[], tau: number, [lo, hi] = [-20, 20]) {
  const fitAt = (slope: number) => {
    const r = y.map((v, i) => v - slope * x[i]!).sort((a, b) => a - b);
    const intercept = r[Math.min(r.length - 1, Math.floor(tau * r.length))]!;
    let loss = 0;
    for (const v of r) loss += (v - intercept) * (tau - (v < intercept ? 1 : 0));
    return { slope, intercept, loss };
  };
  const g = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  let c = fitAt(b - g * (b - a));
  let d = fitAt(a + g * (b - a));
  for (let i = 0; i < 100; i++) {
    if (c.loss < d.loss) {
      b = d.slope;
      d = c;
      c = fitAt(b - g * (b - a));
    } else {
      a = c.slope;
      c = d;
      d = fitAt(a + g * (b - a));
    }
  }
  const best = fitAt((a + b) / 2);
  return { slope: best.slope, intercept: best.intercept };
}
