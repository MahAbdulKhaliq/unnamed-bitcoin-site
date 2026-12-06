import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { BtcHalvings, BtcUsdDaily } from '../../src/lib/data/types.ts';
import { randomInt, seededRng } from '../../src/lib/stats/rng.ts';
import { addDays, parseUtcDate as d, tOf, type UtcDate } from '../../src/lib/time.ts';
import { modules } from '../../src/modules/registry.ts';
import { reconstruct } from './reconstruct.ts';
import { runModules, type LoadedData } from './run-modules.ts';

/** The slice of a power-law vintage these tests read; pipeline/ sees modules only through their manifests. */
interface Vintage {
  asOf: UtcDate;
  kind: string;
  anchor: unknown;
  params: Record<string, number>;
  extremes: unknown[];
}
const readVintages = (dir: string): Vintage[] =>
  readdirSync(dir)
    .sort()
    .flatMap((f) => (JSON.parse(readFileSync(join(dir, f), 'utf8')) as { vintages: Vintage[] }).vintages);
const model = (v: Vintage) => JSON.stringify([v.anchor, v.params, v.extremes]);

const read = <T,>(rel: string) => JSON.parse(readFileSync(new URL(`../../data/${rel}`, import.meta.url), 'utf8')) as T;
const real: LoadedData = {
  prices: read<BtcUsdDaily>('prices/btc-usd.json').rows,
  halvings: read<BtcHalvings>('chain/halvings.json').past.map((h) => d(h.date)),
};
/** The data as it stood on `asOf`: nothing dated later exists at all, so no leak in load() could reach it. */
const cutTo = (asOf: UtcDate): LoadedData => ({ prices: real.prices.filter((r) => r[0] <= asOf), halvings: real.halvings.filter((h) => h <= asOf) });

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'reconstruct-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Fits one day from scratch, in an empty data root, and returns the vintage it writes. */
function refit(asOf: UtcDate): Vintage {
  rmSync(join(root, 'modules'), { recursive: true, force: true });
  runModules({ root, asOf, mode: 'reconstruct', data: cutTo(asOf), modules });
  return readVintages(join(root, 'modules/power-law/vintages'))[0]!;
}

describe('reconstruct', () => {
  test('marks entries reconstructed and starts at the first fittable day', () => {
    expect(reconstruct({ root, from: d('2018-06-01'), to: d('2018-06-30'), data: real, modules })).toBeGreaterThan(0);
    const vs = readVintages(join(root, 'modules/power-law/vintages'));
    expect(vs[0]!.asOf).toBe('2018-06-09');
    expect(vs.every((v) => v.kind === 'reconstructed')).toBe(true);
  });
});

describe('committed vintages', () => {
  const all = readVintages(fileURLToPath(new URL('../../data/modules/power-law/vintages', import.meta.url)));
  // Live vintages were fitted on the prices of their day, which later Coin Metrics revisions or Bitstamp
  // replacements may change, so only reconstructed ones are refitted from today's file.
  const stored = all.filter((v) => v.kind === 'reconstructed');
  const rng = seededRng(20261206);

  test('exist, are reconstructed from 2018-06-09, and are in asOf order', () => {
    expect(stored.length).toBeGreaterThanOrEqual(50);
    expect(all[0]).toMatchObject({ asOf: '2018-06-09', kind: 'reconstructed' });
    expect(all.map((v) => v.asOf)).toEqual(all.map((v) => v.asOf).toSorted());
  });

  test('50 random vintages refit identically from data that ends on their asOf (no look-ahead)', () => {
    const order = stored.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = randomInt(rng, i + 1);
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    for (const i of order.slice(0, 50)) {
      const v = stored[i]!;
      expect(refit(v.asOf), v.asOf).toEqual({ ...v, kind: 'reconstructed' });
    }
  });

  test('on 30 random days, the model then is the latest vintage on or before that day', () => {
    const first = stored[0]!.asOf;
    const last = stored.at(-1)!.asOf; // the reconstructed span, where the refit and the stored history must agree
    const span = tOf(last) - tOf(first);
    for (let k = 0; k < 30; k++) {
      const day = addDays(first, randomInt(rng, span + 1));
      const expected = stored.filter((v) => v.asOf <= day).at(-1)!;
      expect(model(refit(day)), day).toBe(model(expected));
    }
  });
});

