import { percentile } from './percentile/module.ts';
import { powerLaw } from './power-law/module.ts';
import type { SiteModule } from './types.ts';

/** Every module on the site, in nav order. Adding a module means adding its manifest here. */
export const modules: readonly SiteModule[] = [powerLaw, percentile];

/** The modules linked in the nav: live ones, in registry order. Drafts still build but aren't linked. */
export const navModules = (all: readonly SiteModule[] = modules): SiteModule[] => all.filter((m) => m.status === 'live');
