import { formatPrice } from '../../../lib/chart/format.ts';
import { dateOf, parseUtcDate, tOf, type UtcDate } from '../../../lib/time.ts';
import { bands } from './bands.ts';
import type { Extreme, Params } from './types.ts';

export type Violation =
  | { kind: 'fair-not-positive' | 'top-crosses-fair' | 'bottom-crosses-fair' | 'top-diverges' | 'bottom-diverges'; message: string }
  | { kind: 'top-below-line'; date: UtcDate; message: string };

/** Where a sloped gap is sampled: 2010 to 2100. */
const SAMPLE_FROM = tOf(parseUtcDate('2010-01-01'));
const SAMPLE_TO = tOf(parseUtcDate('2100-01-01'));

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
  // A slope makes the gap follow a power of t instead of shrinking to 0, so the convergence checks apply only without one.
  const topS = p.topS ?? 0;
  const botS = p.botS ?? 0;
  if (topS === 0 && !(p.topP > 0)) out.push({ kind: 'top-diverges', message: `top gap exponent ${p.topP} does not converge on fair` });
  if (botS === 0 && !(p.botP > 0)) out.push({ kind: 'bottom-diverges', message: `bottom gap exponent ${p.botP} does not converge on fair` });
  // With a slope the gap's sign can change with t: sample a month at a time from 2010 to 2100 for where a line meets fair.
  const meets = (gap: (t: number) => number) => {
    for (let t = SAMPLE_FROM; t <= SAMPLE_TO; t += 30) if (!(gap(t) > 0)) return dateOf(t).slice(0, 4);
    return null;
  };
  const topYear = topS !== 0 && p.topC > 0 ? meets((t) => p.topC * t ** -p.topP + topS * Math.log(t)) : null;
  const botYear = botS !== 0 && p.botC > 0 ? meets((t) => p.botC * t ** -p.botP - botS * Math.log(t)) : null;
  if (topYear) out.push({ kind: 'top-crosses-fair', message: `top gap slope ${topS} brings the top line down to fair by ${topYear}` });
  if (botYear) out.push({ kind: 'bottom-crosses-fair', message: `bottom gap slope ${botS} brings the bottom line up to fair by ${botYear}` });

  const { top } = bands(p);
  for (const e of extremes) {
    if (e.kind !== 'top' || e.status === 'excluded') continue;
    const line = top(tOf(e.date));
    if (Math.log(e.price / line) < -ON_LINE) out.push({ kind: 'top-below-line', date: e.date, message: `top ${e.date} (${formatPrice(e.price)}) is below the top line (${formatPrice(line)})` });
  }
  return out;
}
