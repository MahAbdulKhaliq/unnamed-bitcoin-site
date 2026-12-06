import { expect, test } from 'vitest';
import { navModules } from './registry.ts';
import type { SiteModule } from './types.ts';

const mod = (id: string, status: SiteModule['status']): SiteModule => ({ id, title: id, summary: '', status, reads: [] });

test('nav lists live modules in registry order and leaves drafts out', () => {
  expect(navModules([mod('a', 'live'), mod('b', 'draft'), mod('c', 'live')]).map((m) => m.id)).toEqual(['a', 'c']);
});
