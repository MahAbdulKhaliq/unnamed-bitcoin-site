import { addDays, type UtcDate } from '../../src/lib/time.ts';
import { runModules, type LoadedData } from './run-modules.ts';
import type { SiteModule } from '../../src/modules/types.ts';

/**
 * Rebuilds module history: runs every hook in `reconstruct` mode as of each day from `from` to `to`,
 * so each day sees only data dated on or before it. Returns how many days wrote a file.
 */
export function reconstruct(opts: { root: string; from: UtcDate; to: UtcDate; data: LoadedData; modules: readonly SiteModule[] }): number {
  let days = 0;
  for (let asOf = opts.from; asOf <= opts.to; asOf = addDays(asOf, 1)) {
    const runs = runModules({ root: opts.root, asOf, mode: 'reconstruct', data: opts.data, modules: opts.modules });
    if (runs.some((r) => r.written.length > 0)) days++;
  }
  return days;
}
