import { formatPrice } from '../../../lib/chart/format.ts';
import { tOf, type UtcDate } from '../../../lib/time.ts';
import { bands } from './bands.ts';
import type { Extreme, Params } from './types.ts';

export type Violation =
  | { kind: 'fair-not-positive' | 'top-crosses-fair' | 'bottom-crosses-fair' | 'top-diverges' | 'bottom-diverges'; message: string }
  | { kind: 'top-below-line'; date: UtcDate; message: string };

/** The fitted top line passes exactly through its binding top; allow for float rounding there. */
const ON_LINE = 1e-9;

/**
 * The spec's invariants, for any parameter set (fitted or typed in by a viewer).
 * The gap terms C·t^−p have the sign of C for every t > 0 and shrink to 0 only when p > 0,
 * so the crossing and convergence checks hold for all t, not a sampled range.
 */
export function checkInvariants(p: Params, extremes: readonly Extreme[]): Violation[] {
  const out: Violation[] = [];
  if (!(p.AFair > 0)) out.push({ kind: 'fair-not-positive', message: `fair coefficient ${p.AFair} is not above 0, so no line can be drawn on a log scale` });
  if (!(p.topC > 0)) out.push({ kind: 'top-crosses-fair', message: `top coefficient ${p.topC} puts the top line at or below fair` });
  if (!(p.botC > 0)) out.push({ kind: 'bottom-crosses-fair', message: `bottom coefficient ${p.botC} puts the bottom line at or above fair` });
  if (!(p.topP > 0)) out.push({ kind: 'top-diverges', message: `top gap exponent ${p.topP} does not converge on fair` });
  if (!(p.botP > 0)) out.push({ kind: 'bottom-diverges', message: `bottom gap exponent ${p.botP} does not converge on fair` });

  const { top } = bands(p);
  for (const e of extremes) {
    if (e.kind !== 'top' || e.status === 'excluded') continue;
    const line = top(tOf(e.date));
    if (Math.log(e.price / line) < -ON_LINE) out.push({ kind: 'top-below-line', date: e.date, message: `top ${e.date} (${formatPrice(e.price)}) is below the top line (${formatPrice(line)})` });
  }
  return out;
}
