import type { SiteModule } from '../types.ts';
import { build } from './build.ts';

export const powerLaw: SiteModule = {
  id: 'power-law',
  title: 'Power-law bands',
  summary: 'A fair price line with top and bottom lines, fitted to past cycle tops and bottoms on log-log axes.',
  status: 'live',
  reads: ['prices', 'halvings'],
  build,
};
