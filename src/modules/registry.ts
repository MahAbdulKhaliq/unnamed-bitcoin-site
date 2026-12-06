import { powerLaw } from './power-law/module.ts';
import type { SiteModule } from './types.ts';

/** Every module on the site, in nav order. Adding a module means adding its manifest here. */
export const modules: readonly SiteModule[] = [powerLaw];
