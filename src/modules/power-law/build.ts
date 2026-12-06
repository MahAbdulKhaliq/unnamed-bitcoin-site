import { parseUtcDate, type UtcDate } from '../../lib/time.ts';
import type { BuildContext } from '../types.ts';
import config from './config/extremes.json' with { type: 'json' };
import { bootstrapBands } from './model/bootstrap.ts';
import { detectExtremes, type ExtremesConfig } from './model/extremes.ts';
import { fit, hasEnoughCycles } from './model/fit.ts';
import type { Anchor } from './model/types.ts';
import { validate } from './model/validation.ts';
import { sameModel, type Vintage, type VintageFile } from './model/vintages.ts';

export const ANCHOR: Anchor = 'latest';
const vintagePath = (year: number) => `vintages/${year}.json`;
const BOOTSTRAP = { draws: 20_000, seed: 20261205 };

/** Where the uncertainty bands are drawn: each quarter's first day, 2013 to 2050, plus the prototype's 2029 top and 2030 bottom dates. */
const bandDates = (): UtcDate[] => {
  const out = ['2029-09-02', '2030-07-29'];
  for (let y = 2013; y <= 2050; y++) for (const m of ['01', '04', '07', '10']) out.push(`${y}-${m}-01`);
  return out.sort().map(parseUtcDate);
};

/**
 * Pipeline hook: detect, fit, and append a vintage when the model changed. A live run also writes the
 * reports for the model in force, dated by its vintage, so an unchanged model leaves every file as it was.
 */
export function build(ctx: BuildContext): void {
  const extremes = detectExtremes(ctx.load('prices'), ctx.load('halvings'), config as ExtremesConfig, ctx.asOf);
  // Before the second confirmed bottom (2018-06-09 on the real data) there is no model to record.
  if (!hasEnoughCycles(extremes)) return;
  const current = appendVintage(ctx, {
    asOf: ctx.asOf,
    kind: ctx.mode === 'live' ? 'live' : 'reconstructed',
    anchor: ANCHOR,
    params: fit(extremes, { anchor: ANCHOR }),
    extremes,
  });
  if (ctx.mode !== 'live') return;
  const halvings = ctx.load('halvings');
  const meta = { schemaVersion: 1, modelAsOf: current.asOf };
  ctx.writeJson('validation.json', { ...meta, dataset: 'power-law-validation', ...validate(extremes, halvings) });
  ctx.writeJson('bootstrap.json', { ...meta, dataset: 'power-law-bootstrap', ...bootstrapBands(extremes, halvings, { ...BOOTSTRAP, dates: bandDates() }) });
}

/** Appends `v` unless it matches the latest stored vintage; returns the vintage now in force. */
function appendVintage(ctx: BuildContext, v: Vintage): Vintage {
  const read = (year: number) => ctx.readJson(vintagePath(year)) as VintageFile | undefined;
  const year = Number(v.asOf.slice(0, 4));
  const years = ctx.list('vintages').flatMap((f) => (/^\d{4}\.json$/.test(f) ? [Number(f.slice(0, 4))] : []));
  const latestYear = years.at(-1);
  const prior = latestYear === undefined ? undefined : read(latestYear)?.vintages.at(-1);
  if (prior && prior.asOf > v.asOf) throw new Error(`Vintages are append-only: ${v.asOf} is before the stored ${prior.asOf}`);
  if (prior && sameModel(prior, v)) return prior;
  const file: VintageFile = read(year) ?? { schemaVersion: 1, dataset: 'power-law-vintages', year, vintages: [] };
  ctx.writeJson(vintagePath(year), { ...file, vintages: [...file.vintages, v] });
  return v;
}
