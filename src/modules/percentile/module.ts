import type { SiteModule } from '../types.ts';

export const percentile: SiteModule = {
  id: 'percentile',
  title: 'Percentile',
  summary: 'How many days closed above or below the latest price, overall, by halving era, and relative to power-law fair.',
  status: 'live',
  reads: ['prices', 'halvings'],
};
