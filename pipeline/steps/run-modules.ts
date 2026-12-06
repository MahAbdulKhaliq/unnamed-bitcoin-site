import { readdirSync } from 'node:fs';
import { isAbsolute, join, relative, resolve as resolvePath } from 'node:path';
import type { UtcDate } from '../../src/lib/time.ts';
import type { BuildContext, DatasetId, Datasets, SiteModule } from '../../src/modules/types.ts';
import { readJson, writeData } from '../json-file.ts';

/** Every shared dataset in full; `load()` cuts it to the run's `asOf`. */
export type LoadedData = Datasets;

export interface RunOptions {
  /** The `data/` directory. Module files go to `<root>/modules/<id>/`. */
  root: string;
  asOf: UtcDate;
  mode: BuildContext['mode'];
  data: LoadedData;
  modules: readonly SiteModule[];
}

export interface ModuleRun {
  id: string;
  /** Paths, relative to the module's directory, whose bytes changed in this run. */
  written: string[];
}

const cutters: { [D in DatasetId]: (all: Datasets[D], asOf: UtcDate) => Datasets[D] } = {
  prices: (rows, asOf) => rows.filter((r) => r[0] <= asOf),
  halvings: (dates, asOf) => dates.filter((d) => d <= asOf),
};

/** A path names a file inside `dir` only if it is relative, has no `..`, and names something below `dir` itself. */
const insideDir = (dir: string, rel: string) => {
  if (/^([a-zA-Z]:|[\\/])/.test(rel) || /[\\/]$/.test(rel) || rel.split(/[\\/]/).includes('..')) return false;
  const r = relative(dir, resolvePath(dir, rel));
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
};

function listDir(path: string): string[] {
  try {
    return readdirSync(path).sort();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
}

/** Runs each module's build hook as of `asOf`, confined to its own data directory. */
export function runModules({ root, asOf, mode, data, modules }: RunOptions): ModuleRun[] {
  return modules.flatMap((mod) => {
    if (!mod.build) return [];
    const dir = join(root, 'modules', mod.id);
    const resolve = (rel: string) => {
      if (!insideDir(dir, rel)) throw new Error(`${mod.id}: "${rel}" is outside data/modules/${mod.id}/`);
      return join(dir, rel);
    };
    const cache = new Map<DatasetId, unknown>();
    const written: string[] = [];
    const ctx: BuildContext = {
      asOf,
      mode,
      load: <D extends DatasetId>(id: D): Datasets[D] => {
        if (!mod.reads.includes(id)) throw new Error(`${mod.id} does not list "${id}" in reads`);
        if (!cache.has(id)) cache.set(id, cutters[id](data[id], asOf));
        return cache.get(id) as Datasets[D];
      },
      readJson: (rel) => readJson(resolve(rel)),
      list: (rel) => listDir(resolve(rel)),
      writeJson: (rel, value) => {
        const changed = writeData(resolve(rel), value);
        if (changed) written.push(rel);
        return changed;
      },
    };
    mod.build(ctx);
    return [{ id: mod.id, written }];
  });
}
