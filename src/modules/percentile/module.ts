import type { SiteModule } from '../types.ts';

export const percentile: SiteModule = {
  id: 'percentile',
  title: 'Percentile',
  summary: 'How many days closed above or below the latest close, overall, by halving era, and against the power-law fair price.',
  status: 'live',
  reads: ['prices', 'halvings'],
};
