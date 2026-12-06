import type { BuildContext } from '../types.ts';
import config from './config/extremes.json' with { type: 'json' };
import { detectExtremes, type ExtremesConfig } from './model/extremes.ts';
import { fit, hasEnoughCycles } from './model/fit.ts';
import type { Anchor } from './model/types.ts';
import { sameModel, type Vintage, type VintageFile } from './model/vintages.ts';

export const ANCHOR: Anchor = 'latest';
const FIRST_YEAR = 2009;
const vintagePath = (year: number) => `vintages/${year}.json`;

/** Pipeline hook: detect, fit, and append a vintage when the model changed. */
export function build(ctx: BuildContext): void {
  const extremes = detectExtremes(ctx.load('prices'), ctx.load('halvings'), config as ExtremesConfig, ctx.asOf);
  // Before the second confirmed bottom (2018-06-09 on the real data) there is no model to record.
  if (!hasEnoughCycles(extremes)) return;
  appendVintage(ctx, {
    asOf: ctx.asOf,
    kind: ctx.mode === 'live' ? 'live' : 'reconstructed',
    anchor: ANCHOR,
    params: fit(extremes, { anchor: ANCHOR }),
    extremes,
  });
}

function appendVintage(ctx: BuildContext, v: Vintage): void {
  const read = (year: number) => ctx.readJson(vintagePath(year)) as VintageFile | undefined;
  const year = Number(v.asOf.slice(0, 4));
  let prior: Vintage | undefined;
  for (let y = year; y >= FIRST_YEAR && !prior; y--) prior = read(y)?.vintages.at(-1);
  if (prior && prior.asOf > v.asOf) throw new Error(`Vintages are append-only: ${v.asOf} is before the stored ${prior.asOf}`);
  if (prior && sameModel(prior, v)) return;
  const file: VintageFile = read(year) ?? { schemaVersion: 1, dataset: 'power-law-vintages', year, vintages: [] };
  ctx.writeJson(vintagePath(year), { ...file, vintages: [...file.vintages, v] });
}
