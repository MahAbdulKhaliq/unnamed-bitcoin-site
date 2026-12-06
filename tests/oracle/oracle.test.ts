// Compares the model's fit with values computed in a Google Sheet (LINEST and cell formulas).
// The expected numbers come only from the sheet, never from src/modules/power-law/model.
import { describe, expect, test } from 'vitest';
import { ols } from '../../src/lib/stats/ols.ts';
import { tOf } from '../../src/lib/time.ts';
import { fit } from '../../src/modules/power-law/model/fit.ts';
import type { Anchor, Extreme } from '../../src/modules/power-law/model/types.ts';
import fixture from '../fixtures/prototype-2026-12-05.json' with { type: 'json' };
import expected from './expected.json' with { type: 'json' };

const extremes = fixture.extremes as Extreme[];
const rel = (a: number, b: number) => Math.abs(a / b - 1);
const TOLERANCE = 1e-9;

describe(`spreadsheet oracle (${expected.sheet})`, () => {
  const p = fit(extremes, { anchor: 'latest' });

  test.each(['top', 'bottom'] as const)('OLS of ln price on ln t through the %ss matches LINEST', (kind) => {
    const pts = extremes.filter((e) => e.kind === kind);
    const { slope, intercept } = ols(pts.map((e) => Math.log(tOf(e.date))), pts.map((e) => Math.log(e.price)));
    expect(rel(slope, expected.regressions[`${kind}Slope`])).toBeLessThan(TOLERANCE);
    expect(rel(intercept, expected.regressions[`${kind}Intercept`])).toBeLessThan(TOLERANCE);
  });

  test.each(Object.entries(expected.params))('%s matches the sheet within 1e-9 relative', (k, v) => {
    expect(rel(p[k as keyof typeof p], v)).toBeLessThan(TOLERANCE);
  });

  test.each([
    ['latest', 'latest'],
    ['ls', 'ls'],
    [{ blend: 0.5 }, 'blend0.5'],
  ] as [Anchor, keyof typeof expected.botC][])('botC with anchor %j matches the sheet', (anchor, key) => {
    expect(rel(fit(extremes, { anchor }).botC, expected.botC[key])).toBeLessThan(TOLERANCE);
  });
});
