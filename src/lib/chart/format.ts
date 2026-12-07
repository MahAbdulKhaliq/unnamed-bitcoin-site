import { dateOf } from '../time.ts';

/**
 * $0.06, $99.99, $999.9, $107,774: two decimals below $100, one below $1,000, whole dollars above. Prices from
 * extreme typed settings read $1.23e+40 from a thousand trillion up, and a value that is not a finite number reads n/a.
 */
export const formatPrice = (p: number): string => {
  if (!Number.isFinite(p)) return 'n/a';
  if (p < 100) return `$${p.toFixed(2)}`;
  if (p < 1000) return `$${p.toFixed(1)}`;
  return p < 1e15 ? `$${Math.round(p).toLocaleString('en-US')}` : `$${p.toExponential(2)}`;
};

/** "Dec 16, 2017" for day t. */
export const formatDate = (t: number): string =>
  new Date(`${dateOf(t)}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** A log price axis label: powers of ten only, null for the minor ticks between them. */
export function formatPriceTick(v: number): string | null {
  const e = Math.round(Math.log10(v));
  if (Math.abs(Math.log10(v) - e) > 1e-6) return null;
  // Axes stretched by extreme typed settings label in powers of ten ($1e-150) instead of hundreds of digits.
  if (e < -6 || e > 15) return `$1e${e > 0 ? '+' : ''}${e}`;
  return v < 1 ? `$${v.toFixed(-e)}` : `$${Math.round(v).toLocaleString('en-US')}`;
}
