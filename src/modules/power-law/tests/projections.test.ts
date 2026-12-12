import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { BtcHalvings, BtcUsdDaily } from '../../../lib/data/types.ts';
import { addDays, parseUtcDate, tOf } from '../../../lib/time.ts';
import config from '../config/extremes.json' with { type: 'json' };
import prototype from '../config/prototype.json' with { type: 'json' };
import { bands } from '../model/bands.ts';
import { detectExtremes, type ExtremesConfig } from '../model/extremes.ts';
import { measureOffsets, projectCycles, type FutureHalving } from '../model/project.ts';

const readData = <T>(rel: string) => JSON.parse(readFileSync(new URL(`../../../../data/${rel}`, import.meta.url), 'utf8')) as T;
const halvingFile = readData<BtcHalvings>('chain/halvings.json');
const past = halvingFile.past.map((h) => parseUtcDate(h.date));
const asOf = parseUtcDate('2026-12-05');
const extremes = detectExtremes(readData<BtcUsdDaily>('prices/btc-usd.json').rows, past, config as ExtremesConfig, asOf);

describe('measureOffsets (RESEARCH §2, halving offsets)', () => {
  test('tops: the last confirmed top of each cycle, +371, +525, +546, +534 days', () => {
    expect(measureOffsets(extremes, past).top).toEqual({ min: 371, mean: 494, max: 546 });
  });

  test('bottoms: confirmed bottoms only, +777, +889, +912 days (the provisional 2026 low is left out)', () => {
    const { bottom } = measureOffsets(extremes, past);
    expect([bottom.min, bottom.max]).toEqual([777, 912]);
    expect(bottom.mean).toBeCloseTo(859.333, 3);
  });
});

// The halving forecast as of 2026-12-07. The daily data update refreshes data/chain/halvings.json, which moves these
// dates by a day now and then, so the pinned dates below would break if they read the live file.
const forecast: FutureHalving[] = [
  ['2028-04-14', '2028-03-30', '2028-04-29'],
  ['2032-04-18', '2032-02-19', '2032-06-16'],
  ['2036-04-22', '2036-01-10', '2036-08-03'],
].map(([date, earliest, latest]) => ({ date: parseUtcDate(date!), earliest: parseUtcDate(earliest!), latest: parseUtcDate(latest!) }));

describe('projectCycles', () => {
  test('the prototype preset reproduces all 12 projected markers of the prototype', () => {
    const fixed = (n: number) => ({ min: n, mean: n, max: n });
    const halvings = prototype.halvings.map((d): FutureHalving => ({ date: parseUtcDate(d), earliest: parseUtcDate(d), latest: parseUtcDate(d) }));
    const got = projectCycles(prototype.params, halvings, { top: fixed(prototype.offsets.top), bottom: fixed(prototype.offsets.bottom) });
    // docs/plan/prototype/v2-power-law-bands.html, projTops and projBottoms
    const tops = [['2029-09-02', 302661], ['2033-09-02', 643076], ['2037-09-02', 1224272], ['2041-09-02', 2147807], ['2045-09-02', 3537112], ['2049-09-02', 5538819]];
    const bottoms = [['2030-07-29', 101887], ['2034-07-29', 234729], ['2038-07-29', 476859], ['2042-07-29', 882689], ['2046-07-29', 1521030], ['2050-07-29', 2476361]];
    for (const [kind, expected] of [['top', tops], ['bottom', bottoms]] as const) {
      const mine = got.filter((p) => p.kind === kind);
      expect(mine.map((p) => p.date)).toEqual(expected.map(([d]) => d));
      mine.forEach((p, i) => expect(Math.abs(p.price - (expected[i]![1] as number))).toBeLessThan(1));
      for (const p of mine) expect([p.earliest, p.latest]).toEqual([p.date, p.date]);
    }
  });

  test("measured offsets give a date range that widens with the halving forecast's own range", () => {
    const got = projectCycles(prototype.params, forecast, measureOffsets(extremes, past));
    expect(got.map((p) => p.kind)).toEqual(['top', 'bottom', 'top', 'bottom', 'top', 'bottom']);
    const first = got[0]!;
    // 2028-04-14 forecast (2028-03-30…2028-04-29): top at +494 (range +371…+546)
    expect(first).toMatchObject({ halving: '2028-04-14', date: '2029-08-21', earliest: '2029-04-05', latest: '2029-10-27' });
    for (const p of got) expect(p.earliest <= p.date && p.date <= p.latest).toBe(true);
    // priced at the marker (mean) date, not at either end of the range
    const line = bands(prototype.params);
    for (const p of got) expect(p.price).toBe(line[p.kind](tOf(p.date)));
    expect(first.price).not.toBe(line.top(tOf(first.earliest)));
  });

  test('leaning to the year end stretches each range to 31 December and never moves a marker earlier', () => {
    const offsets = measureOffsets(extremes, past);
    const plain = projectCycles(prototype.params, forecast, offsets);
    const lean = projectCycles(prototype.params, forecast, offsets, { leanToYearEnd: true });
    const line = bands(prototype.params);
    lean.forEach((p, i) => {
      const q = plain[i]!;
      expect(p.earliest).toBe(q.earliest);
      expect(p.latest).toBe(`${q.latest.slice(0, 4)}-12-31`);
      const middle = addDays(p.earliest, Math.round((tOf(p.latest) - tOf(p.earliest)) / 2));
      expect(p.date).toBe(middle > q.date ? middle : q.date);
      expect(p.date >= q.date && p.date <= p.latest).toBe(true);
      expect(p.price).toBe(line[p.kind](tOf(p.date)));
    });
    // 2028 halving: the top keeps its mean date (the middle, Aug 18, is earlier); the bottom moves to the middle.
    expect(lean[0]).toMatchObject({ date: '2029-08-21', earliest: '2029-04-05', latest: '2029-12-31' });
    expect(lean[1]!.latest).toBe('2030-12-31');
    expect(lean[1]!.date > plain[1]!.date).toBe(true);
  });

  test('offsets need at least one confirmed extreme of each kind', () => {
    const tops = extremes.filter((e) => e.kind === 'top');
    expect(() => measureOffsets(tops, past)).toThrow(/no confirmed bottom/);
    expect(() => measureOffsets([], past)).toThrow(/no confirmed top/);
  });
});
