import { describe, expect, test } from 'vitest';
import fixture from '../../../../tests/fixtures/prototype-2026-12-05.json' with { type: 'json' };
import prototype from '../config/prototype.json' with { type: 'json' };
import { checkInvariants } from '../model/invariants.ts';
import type { Extreme } from '../model/types.ts';

const extremes = fixture.extremes as Extreme[];
const p = prototype.params;
const kinds = (params: typeof p) => checkInvariants(params, extremes).map((v) => v.kind);

describe('checkInvariants', () => {
  test('the prototype settings hold every invariant', () => expect(checkInvariants(p, extremes)).toEqual([]));

  test('a negative top coefficient puts the top line below fair', () => {
    expect(kinds({ ...p, topC: -5 })).toContain('top-crosses-fair');
  });

  test('a negative bottom coefficient puts the bottom line above fair', () => {
    expect(kinds({ ...p, botC: -1 })).toEqual(['bottom-crosses-fair']);
  });

  test('a non-positive gap exponent stops a band converging on fair', () => {
    expect(kinds({ ...p, botP: 0 })).toEqual(['bottom-diverges']);
    expect(kinds({ ...p, topP: -0.1 })).toContain('top-diverges');
  });

  test('a fair coefficient at or below 0 draws nothing, so it is flagged', () => {
    expect(kinds({ ...p, AFair: 0 })).toEqual(['fair-not-positive']);
    expect(kinds({ ...p, AFair: -1e-13 })).toEqual(['fair-not-positive']);
  });

  test('a provisional top counts; an excluded one does not', () => {
    const below = (status: Extreme['status']): Extreme[] => [{ kind: 'top', date: '2026-12-05' as Extreme['date'], price: 1000, basis: 'close', status, source: 'detected' }];
    expect(checkInvariants(p, below('provisional')).map((v) => v.kind)).toEqual(['top-below-line']);
    expect(checkInvariants(p, below('excluded'))).toEqual([]);
  });

  test('raising the top coefficient 1% leaves the binding top below the line', () => {
    expect(checkInvariants({ ...p, topC: p.topC * 1.01 }, extremes)).toEqual([
      { kind: 'top-below-line', date: '2025-10-06', message: expect.stringMatching(/^top 2025-10-06 \(\$[\d,]+\) is below the top line \(\$[\d,]+\)$/) },
    ]);
  });
});
