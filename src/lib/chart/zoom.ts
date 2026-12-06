// Zoom and pan on log axes, as pure range arithmetic. Every operation works on log values, so the same gesture
// moves the same distance wherever it happens on the axis.
import { X_MAX, X_MIN } from './yearTicks.ts';

export type Span = [number, number];
/** A zoomed view. `y: null` means the price axis fits whatever is visible. */
export interface Range {
  x: Span;
  y: Span | null;
}

export interface AxisLimits {
  lo: number;
  hi: number;
  /** The narrowest span allowed around a centre value, in log units. */
  minLogSpan: (centre: number) => number;
}

/** Time: 2010 to 2051, at least 30 days wide. */
export const X_LIMITS: AxisLimits = { lo: X_MIN, hi: X_MAX, minLogSpan: (c) => Math.log((c + 15) / Math.max(c - 15, 1)) };
/** Price: $0.001 to $100M, at least 5% from bottom to top. */
export const Y_LIMITS: AxisLimits = { lo: 1e-3, hi: 1e8, minLogSpan: () => Math.log(1.05) };

const L = Math.log;
const E = Math.exp;

/** Keeps a span inside the limits and no narrower than allowed, moving it rather than squeezing it where it can. */
export function clampSpan([a, b]: Span, limits: AxisLimits): Span {
  let [la, lb] = a <= b ? [L(a), L(b)] : [L(b), L(a)];
  const [lo, hi] = [L(limits.lo), L(limits.hi)];
  const min = Math.min(limits.minLogSpan(E((la + lb) / 2)), hi - lo);
  if (lb - la < min) {
    const mid = (la + lb) / 2;
    [la, lb] = [mid - min / 2, mid + min / 2];
  }
  if (lb - la > hi - lo) [la, lb] = [lo, hi];
  if (la < lo) [la, lb] = [lo, lb + (lo - la)];
  if (lb > hi) [la, lb] = [la - (lb - hi), hi];
  return [E(Math.max(la, lo)), E(Math.min(lb, hi))];
}

/** Zooms a span about a focal value: factor 2 halves the log span, 0.5 doubles it. The focal value stays put. */
export function zoomSpan([a, b]: Span, focal: number, factor: number, limits: AxisLimits): Span {
  const lf = L(focal);
  return clampSpan([E(lf - (lf - L(a)) / factor), E(lf + (L(b) - lf) / factor)], limits);
}

/** Moves a span by a fraction of its own log width: +0.1 shows later or higher values. */
export function panSpan([a, b]: Span, fraction: number, limits: AxisLimits): Span {
  const d = (L(b) - L(a)) * fraction;
  return clampSpan([E(L(a) + d), E(L(b) + d)], limits);
}

/** True when the span covers the whole axis. */
export const isFull = ([a, b]: Span, limits: AxisLimits) => Math.abs(L(a) - L(limits.lo)) < 1e-9 && Math.abs(L(b) - L(limits.hi)) < 1e-9;
