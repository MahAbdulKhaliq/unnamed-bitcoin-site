import { describe, expect, test } from 'vitest';
import { parseUtcDate, tOf } from '../../../lib/time.ts';
import fixture from '../../../../tests/fixtures/prototype-2026-12-05.json' with { type: 'json' };
import prototype from '../config/prototype.json' with { type: 'json' };
import { bands } from '../model/bands.ts';
import { fit } from '../model/fit.ts';
import type { Extreme } from '../model/types.ts';

const extremes = fixture.extremes as Extreme[];
const rel = (a: number, b: number) => Math.abs(a / b - 1);
const t = (date: string) => tOf(parseUtcDate(date));

describe('golden master: the prototype fit from its 9 extremes', () => {
  const p = fit(extremes, { anchor: 'latest' });

  test.each(['nFair', 'AFair', 'topP', 'topC'] as const)('%s matches within 1e-9 relative', (k) => {
    expect(rel(p[k], prototype.params[k])).toBeLessThan(1e-9);
  });

  test.each(['botP', 'botC'] as const)('%s matches within 1e-4 relative (RESEARCH §3)', (k) => {
    expect(rel(p[k], prototype.params[k])).toBeLessThan(1e-4);
  });

  test.each(fixture.reference)('$line on $date is $price, within one dollar', ({ date, line, price }) => {
    const value = bands(p)[line as 'fair' | 'top' | 'bottom'](t(date));
    expect(Math.abs(value - price)).toBeLessThan(1);
  });
});

describe('fit', () => {
  test('ignores excluded extremes', () => {
    const excluded: Extreme = { kind: 'top', date: parseUtcDate('2011-06-08'), price: 29.03, basis: 'close', status: 'excluded', source: 'detected' };
    expect(fit([...extremes, excluded], { anchor: 'latest' })).toEqual(fit(extremes, { anchor: 'latest' }));
  });

  test('anchors change only botC: latest goes through the latest low, blend 0.5 is the geometric mean of latest and ls', () => {
    const latest = fit(extremes, { anchor: 'latest' });
    const ls = fit(extremes, { anchor: 'ls' });
    const half = fit(extremes, { anchor: { blend: 0.5 } });
    expect(bands(latest).bottom(t('2026-12-05'))).toBeCloseTo(40800, 6);
    expect(Math.abs(ls.botC / latest.botC - 1)).toBeGreaterThan(0.01);
    expect(half.botC).toBeCloseTo(Math.sqrt(latest.botC * ls.botC), 9);
    expect({ ...ls, botC: 0 }).toEqual({ ...latest, botC: 0 });
  });

  test('needs at least two tops and two bottoms', () => {
    const oneTop = extremes.filter((e) => e.kind === 'bottom' || e.date === '2025-10-06');
    expect(() => fit(oneTop, { anchor: 'latest' })).toThrow(/at least 2 tops and 2 bottoms/);
  });

  test('a blend outside 0…1 is rejected', () => {
    for (const blend of [-0.1, 1.5, Number.NaN]) {
      expect(() => fit(extremes, { anchor: { blend } })).toThrow(/blend must be between 0 and 1/);
    }
  });

  test('a top at or below fair cannot be fitted', () => {
    const low = extremes.map((e) => (e.date === '2017-12-16' ? { ...e, price: 1 } : e));
    expect(() => fit(low, { anchor: 'latest' })).toThrow(/top 2017-12-16 is not above fair/);
  });
});
