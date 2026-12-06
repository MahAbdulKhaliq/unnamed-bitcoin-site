import type { PriceRow } from '../lib/data/types.ts';
import type { UtcDate } from '../lib/time.ts';

/** Shared datasets a build hook can read, already cut to `asOf`. */
export interface Datasets {
  /** Daily price rows dated on or before `asOf`. */
  prices: readonly PriceRow[];
  /** UTC dates of past halvings on or before `asOf`. */
  halvings: readonly UtcDate[];
}
export type DatasetId = keyof Datasets;

export interface BuildContext {
  /** The day the hook builds for. `load` never returns anything dated after it. */
  asOf: UtcDate;
  /** `live`: the daily run. `reconstruct`: rebuilding history one past day at a time. */
  mode: 'live' | 'reconstruct';
  /** A dataset the module lists in `reads`, cut to `asOf`. */
  load: <D extends DatasetId>(id: D) => Datasets[D];
  /** Reads a file under the module's own data directory; undefined if it doesn't exist. */
  readJson: (relPath: string) => unknown;
  /** File names in a directory under the module's own data directory, sorted; empty if it doesn't exist. */
  list: (relDir: string) => string[];
  /** Writes a file under the module's own data directory if its bytes change; returns whether it wrote. */
  writeJson: (relPath: string, value: unknown) => boolean;
}

/** A module's manifest. The registry lists these; nav and the pipeline read nothing else. */
export interface SiteModule {
  /** Route `/<id>/` and data directory `data/modules/<id>/`. */
  id: string;
  title: string;
  summary: string;
  /** `draft` modules build but are not linked in nav. */
  status: 'live' | 'draft';
  reads: readonly DatasetId[];
  build?: (ctx: BuildContext) => void;
}
