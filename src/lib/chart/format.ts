import { dateOf } from '../time.ts';

/** $0.06, $99.99, $999.9, $107,774: two decimals below $100, one below $1,000, whole dollars above. */
export const formatPrice = (p: number): string =>
  '$' + (p < 100 ? p.toFixed(2) : p < 1000 ? p.toFixed(1) : Math.round(p).toLocaleString('en-US'));

/** "Dec 16, 2017" for day t. */
export const formatDate = (t: number): string =>
  new Date(`${dateOf(t)}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** A log price axis label: powers of ten only, null for the minor ticks between them. */
export function formatPriceTick(v: number): string | null {
  const e = Math.round(Math.log10(v));
  if (Math.abs(Math.log10(v) - e) > 1e-6) return null;
  return v < 1 ? `$${v.toFixed(-e)}` : `$${Math.round(v).toLocaleString('en-US')}`;
}
