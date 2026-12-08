// The home page's short form of "Where Bitcoin stands": the power-law page's reading, in a sentence and three figures.
import { formatPrice } from '../../../lib/chart/format.ts';
import type { bands } from '../model/bands.ts';
import type { Standing } from '../model/standing.ts';
import { pct } from './standing.ts';

export function summary({ now, recent }: Standing, line: ReturnType<typeof bands>) {
  const fair = line.fair(now.t);
  return {
    verb: now.side === 'below' ? 'worse' : 'better',
    share: pct(recent),
    since: `since the ${recent.from.slice(0, 4)} halving`,
    priceLabel: now.source === 'live' ? 'Live price' : 'Close',
    price: formatPrice(now.price),
    fair: formatPrice(fair),
    ratio: `(${(now.price / fair).toFixed(2)}×)`,
    place: `${Math.round(Math.min(1, Math.max(0, now.position)) * 100)}% of the way from bottom to top`,
  };
}
