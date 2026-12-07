import { describe, expect, test } from 'vitest';
import { parseUtcDate, tOf } from '../../../lib/time.ts';
import traditional from '../config/traditional.json';
import { bands } from '../model/bands.ts';
import { checkInvariants } from '../model/invariants.ts';
import { standing } from '../model/standing.ts';
import type { Params } from '../model/types.ts';

const base: Params = { nFair: 5.845, AFair: 10 ** -17.016, topP: 0, topC: 1, botP: 0, botC: 1 };
const ts = [500, 1000, 4000, 11_000, 30_000];
const rel = (a: number, b: number) => Math.abs(a / b - 1);

describe('gap slopes', () => {
  test('with a gap exponent of 0, a slope makes each line its own power law 10^a x t^n', () => {
    const p: Params = { ...base, topC: Math.LN10 * 3.647, topS: -0.816, botC: Math.log(1 / 0.35), botS: 0.1 };
    const line = bands(p);
    for (const t of ts) {
      expect(rel(line.top(t), 10 ** (-17.016 + 3.647) * t ** (5.845 - 0.816))).toBeLessThan(1e-12);
      expect(rel(line.bottom(t), 0.35 * 10 ** -17.016 * t ** (5.845 + 0.1))).toBeLessThan(1e-12);
    }
  });

  test('absent slopes are slopes of 0: the fitted lines are unchanged', () => {
    const fitted: Params = { nFair: 4.5, AFair: 7e-13, topP: 0.65, topC: 137, botP: 0.47, botC: 61 };
    const [a, b] = [bands(fitted), bands({ ...fitted, topS: 0, botS: 0 })];
    for (const t of ts) expect([a.top(t), a.bottom(t), a.fair(t)]).toEqual([b.top(t), b.bottom(t), b.fair(t)]);
  });

  test('the Traditional preset is Bitbo: fit 10^-17.016 t^5.845, support 0.35x, resistance 10^(3.647) x fair-A x t^(5.845 - 0.816)', () => {
    const line = bands(traditional.params);
    for (const t of ts) {
      const fair = 10 ** -17.016 * t ** 5.845;
      expect(rel(line.fair(t), fair)).toBeLessThan(1e-12);
      expect(rel(line.bottom(t), 0.35 * fair)).toBeLessThan(1e-12);
      expect(rel(line.top(t), 10 ** (-17.016 + 3.647) * t ** (5.845 - 0.816))).toBeLessThan(1e-12);
    }
  });
});

describe('invariants with a slope', () => {
  test('a slope that brings a line to fair before 2100 warns with the year; the convergence check does not apply', () => {
    // The gap 8.398 - 0.816 ln t reaches 0 at ln t = 10.29, t = 29,500 days: 2089.
    const p: Params = { ...base, topC: Math.LN10 * 3.647, topS: -0.816 };
    const v = checkInvariants(p, []);
    expect(v.find((x) => x.kind === 'top-crosses-fair')?.message).toBe('top gap slope -0.816 brings the top line down to fair by 2089');
    expect(v.some((x) => x.kind === 'top-diverges')).toBe(false);
    // The bottom has no slope, so its exponent of 0 still does not converge.
    expect(v.some((x) => x.kind === 'bottom-diverges')).toBe(true);
  });

  test('a slope that never meets fair before 2100 gives no crossing warning', () => {
    expect(checkInvariants({ ...base, topS: 0.1, botS: -0.1 }, []).filter((x) => x.kind.endsWith('crosses-fair'))).toEqual([]);
  });

  test('a bottom slope that lifts the bottom line to fair warns with the year', () => {
    const v = checkInvariants({ ...base, botC: 2, botS: 0.25 }, []);
    // 2 - 0.25 ln t <= 0 from ln t = 8, t = 2981 days: 2017.
    expect(v.find((x) => x.kind === 'bottom-crosses-fair')?.message).toBe('bottom gap slope 0.25 brings the bottom line up to fair by 2017');
  });
});

test('lines that cross on the data days give no ranking instead of a band turned upside down', () => {
  const t = tOf(parseUtcDate('2020-01-01'));
  const days = [[t, 7000] as const];
  // The top's slope pulls it below the bottom line by 2020.
  const p: Params = { ...base, topC: 0.1, topS: -0.5 };
  expect(standing({ days, halvings: [], extremes: [], params: p, now: { t, price: 7000, source: 'close' } })).toBeNull();
});

test('a top line pulled under fair on any data day gives no ranking, even while it stays above the bottom line', () => {
  // topC 1 with slope -0.15 meets fair at ln t = 6.7, t = 786 days (2011); 2020 is well past it, the bottom far below.
  const t = tOf(parseUtcDate('2020-01-01'));
  const p: Params = { ...base, topC: 1, topS: -0.15, botC: 5 };
  const line = bands(p);
  expect(line.top(t) < line.fair(t) && line.top(t) > line.bottom(t)).toBe(true);
  expect(standing({ days: [[t, 7000]], halvings: [], extremes: [], params: p, now: { t, price: 7000, source: 'close' } })).toBeNull();
});
