/** A round step at least `raw`: 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * (1 - 1e-12))!;
}

/**
 * Tick values from lo to hi for a log axis: 1–2–5 steps if that gives at most `max`, otherwise powers of ten.
 * A narrow range where 1–2–5 gives fewer than `min` uses evenly stepped round values instead (a narrow log range
 * is close to linear, so they still read as evenly spaced).
 */
export function logTicks(lo: number, hi: number, max = 7, min = 3): number[] {
  const within = (steps: readonly number[]) => {
    const out: number[] = [];
    for (let k = Math.floor(Math.log10(lo)); k <= Math.ceil(Math.log10(hi)); k++) {
      for (const m of steps) {
        const v = Number((m * 10 ** k).toPrecision(12));
        if (v >= lo && v <= hi) out.push(v);
      }
    }
    return out;
  };
  const fine = within([1, 2, 5]);
  if (fine.length > max) return within([1]);
  if (fine.length >= min) return fine;
  const step = niceStep((hi - lo) / Math.max(max - 1, 1));
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi * (1 + 1e-12); v += step) out.push(Number(v.toPrecision(12)));
  return out;
}
