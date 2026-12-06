import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { BtcHalvings, BtcUsdDaily, PriceRow } from '../../src/lib/data/types.ts';
import { parseUtcDate } from '../../src/lib/time.ts';
import type { BuildContext, SiteModule } from '../../src/modules/types.ts';
import { modules } from '../../src/modules/registry.ts';
import { runModules, type LoadedData } from './run-modules.ts';

const d = parseUtcDate;
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'modules-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const listFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listFiles(join(dir, e.name)) : [join(dir, e.name)]));

const relFiles = () => listFiles(root).map((f) => relative(root, f).split(sep).join('/'));

const rows: PriceRow[] = [
  ['2026-12-03', 100, 90, 'cm'],
  ['2026-12-04', 110, 95, 'cm'],
  ['2026-12-05', 120, 99, 'cm'],
];
const data: LoadedData = { prices: rows, halvings: [d('2024-04-20'), d('2028-04-14')] };

/** The slice of a power-law vintage file these tests read; pipeline/ sees modules only through their manifests. */
interface VintageFile {
  vintages: { asOf: string; kind: string; anchor: unknown; params: Record<string, number>; extremes: { kind: string; status: string; date: string; price: number }[] }[];
}

/** A module that records what its hook saw and writes one file. */
function probe(overrides: Partial<SiteModule> = {}) {
  const seen: { asOf: string; mode: string; prices: readonly PriceRow[]; halvings: readonly string[] }[] = [];
  const mod: SiteModule = {
    id: 'probe',
    title: 'Probe',
    summary: '',
    status: 'draft',
    reads: ['prices', 'halvings'],
    build: (ctx: BuildContext) => {
      seen.push({ asOf: ctx.asOf, mode: ctx.mode, prices: ctx.load('prices'), halvings: ctx.load('halvings') });
      ctx.writeJson('out/state.json', { n: ctx.load('prices').length });
    },
    ...overrides,
  };
  return { mod, seen };
}

describe('runModules', () => {
  test('load() cuts every dataset to asOf', () => {
    const { mod, seen } = probe();
    runModules({ root, asOf: d('2026-12-04'), mode: 'live', data, modules: [mod] });
    expect(seen[0]!.prices.map((r) => r[0])).toEqual(['2026-12-03', '2026-12-04']);
    expect(seen[0]!.halvings).toEqual(['2024-04-20']);
    expect(seen[0]!.mode).toBe('live');
  });

  test("writes go only to the module's own directory and report whether they changed", () => {
    const { mod } = probe();
    const first = runModules({ root, asOf: d('2026-12-05'), mode: 'live', data, modules: [mod] });
    const second = runModules({ root, asOf: d('2026-12-05'), mode: 'live', data, modules: [mod] });
    expect(relFiles()).toEqual(['modules/probe/out/state.json']);
    expect(JSON.parse(readFileSync(join(root, 'modules/probe/out/state.json'), 'utf8'))).toEqual({ n: 3 });
    expect(first).toEqual([{ id: 'probe', written: ['out/state.json'] }]);
    expect(second).toEqual([{ id: 'probe', written: [] }]);
  });

  test('a path that leaves the module directory is refused', () => {
    for (const bad of ['../other/x.json', '/etc/x.json', 'a/../../x.json', 'C:/x.json', '', '.', 'out/']) {
      const { mod } = probe({ build: (ctx) => ctx.writeJson(bad, {}) });
      expect(() => runModules({ root, asOf: d('2026-12-05'), mode: 'live', data, modules: [mod] }), bad).toThrow(/outside data\/modules\/probe/);
    }
    expect(listFiles(root)).toEqual([]);
  });

  test('a module can load only the datasets it declares', () => {
    const { mod } = probe({ reads: ['prices'] });
    expect(() => runModules({ root, asOf: d('2026-12-05'), mode: 'live', data, modules: [mod] })).toThrow(/does not list "halvings" in reads/);
  });

  test('readJson sees what the module wrote earlier', () => {
    const got: unknown[] = [];
    const mod: SiteModule = { ...probe().mod, build: (ctx) => { got.push(ctx.readJson('a.json')); ctx.writeJson('a.json', { v: 1 }); } };
    runModules({ root, asOf: d('2026-12-05'), mode: 'live', data, modules: [mod] });
    runModules({ root, asOf: d('2026-12-05'), mode: 'live', data, modules: [mod] });
    expect(got).toEqual([undefined, { v: 1 }]);
  });
});

describe('registry', () => {
  test('lists power-law with a build hook, and ids are unique', () => {
    expect(modules.map((m) => m.id)).toContain('power-law');
    expect(new Set(modules.map((m) => m.id)).size).toBe(modules.length);
    expect(typeof modules.find((m) => m.id === 'power-law')!.build).toBe('function');
  });
});

describe('power-law hook on the committed data', () => {
  const prices = JSON.parse(readFileSync(new URL('../../data/prices/btc-usd.json', import.meta.url), 'utf8')) as BtcUsdDaily;
  const halvings = JSON.parse(readFileSync(new URL('../../data/chain/halvings.json', import.meta.url), 'utf8')) as BtcHalvings;
  const real: LoadedData = { prices: prices.rows, halvings: halvings.past.map((h) => d(h.date)) };
  const asOf = d('2026-12-05');
  const run = (data: LoadedData, on = asOf) => runModules({ root, asOf: on, mode: 'live', data, modules });
  const vintages = () => (JSON.parse(readFileSync(join(root, 'modules/power-law/vintages/2026.json'), 'utf8')) as VintageFile).vintages;

  test('writes only under data/modules/power-law/', () => {
    expect(run(real)).toEqual([{ id: 'power-law', written: ['vintages/2026.json', 'validation.json', 'bootstrap.json'] }]);
    expect(relFiles()).toEqual(['modules/power-law/bootstrap.json', 'modules/power-law/validation.json', 'modules/power-law/vintages/2026.json']);
    expect(vintages()).toHaveLength(1);
    expect(vintages()[0]).toMatchObject({ asOf, kind: 'live', anchor: 'latest' });
  });

  test('a second run on the same data appends nothing', () => {
    run(real);
    expect(run(real)).toEqual([{ id: 'power-law', written: [] }]);
    expect(vintages()).toHaveLength(1);
  });

  test('a new provisional low appends exactly one entry', () => {
    run(real);
    const before = vintages()[0]!.extremes.find((e) => e.status === 'provisional' && e.kind === 'bottom')!;
    const rows = prices.rows.map((r): PriceRow => (r[0] === '2026-12-05' ? [r[0], before.price - 1000, r[2], r[3]] : r));
    const lower: LoadedData = { ...real, prices: rows };
    expect(run(lower)).toEqual([{ id: 'power-law', written: ['vintages/2026.json', 'validation.json', 'bootstrap.json'] }]);
    expect(run(lower)).toEqual([{ id: 'power-law', written: [] }]);
    const after = vintages();
    expect(after).toHaveLength(2);
    expect(after[1]!.extremes.find((e) => e.status === 'provisional' && e.kind === 'bottom')).toMatchObject({ date: '2026-12-05', price: before.price - 1000 });
    expect(after[1]!.params.botC).not.toBe(after[0]!.params.botC);
  });

  test('a date without 2 confirmed bottoms writes no vintage', () => {
    expect(run(real, d('2018-06-08'))).toEqual([{ id: 'power-law', written: [] }]);
    expect(run(real, d('2018-06-09'))).toEqual([{ id: 'power-law', written: ['vintages/2018.json', 'validation.json', 'bootstrap.json'] }]);
  });

  test('validation.json is dated by the model in force and matches the walk-forward check', () => {
    run(real);
    const report = JSON.parse(readFileSync(join(root, 'modules/power-law/validation.json'), 'utf8')) as {
      modelAsOf: string;
      bottom: { walkForward: { summary: { latest: { meanAbsLogError: number } } } };
    };
    expect(report.modelAsOf).toBe('2026-12-05');
    // Detected extremes: the provisional low is the 2026-12-05 close ($42,835), not the prototype's intraday $40,800.
    expect(report.bottom.walkForward.summary.latest.meanAbsLogError).toBeCloseTo(0.303, 2);
    const after = runModules({ root, asOf: d('2026-12-06'), mode: 'live', data: real, modules });
    expect(after).toEqual([{ id: 'power-law', written: [] }]);
  });

  test('reconstruct mode writes vintages only', () => {
    expect(runModules({ root, asOf, mode: 'reconstruct', data: real, modules })).toEqual([{ id: 'power-law', written: ['vintages/2026.json'] }]);
  });

  test('an asOf before a vintage in a later year file is refused, and the reports are left alone', () => {
    run(real);
    const before = readFileSync(join(root, 'modules/power-law/validation.json'), 'utf8');
    expect(() => run(real, d('2024-06-01'))).toThrow(/append-only: 2024-06-01 is before the stored 2026-12-05/);
    expect(readFileSync(join(root, 'modules/power-law/validation.json'), 'utf8')).toBe(before);
    expect(relFiles()).not.toContain('modules/power-law/vintages/2024.json');
  });

  test('an empty newest year file does not hide the vintages before it', () => {
    run(real);
    writeFileSync(join(root, 'modules/power-law/vintages/2027.json'), JSON.stringify({ vintages: [] }));
    expect(() => run(real, d('2026-11-01'))).toThrow(/before the stored 2026-12-05/);
  });

  test('an asOf before the latest stored vintage is refused', () => {
    run(real);
    expect(() => run(real, d('2026-11-01'))).toThrow(/append-only: 2026-11-01 is before the stored 2026-12-05/);
  });
});
