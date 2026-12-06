import type { SiteModule } from '../types.ts';
import { build } from './build.ts';

export const powerLaw: SiteModule = {
  id: 'power-law',
  title: 'Power-law bands',
  summary: 'Fair price with conservative top and bottom lines fitted to cycle extremes, on log–log axes.',
  status: 'live',
  reads: ['prices', 'halvings'],
  build,
};
