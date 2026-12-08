import { describe, expect, it } from 'vitest';
import { sparkline } from './sparkline.ts';

const box = { width: 200, height: 100, pad: { top: 10, right: 20, bottom: 10, left: 0 } };

describe('sparkline', () => {
  const s = sparkline([[[0, 1], [50, 10], [100, 1000]], [[0, 100], [100, 100]]], box);

  it('maps the time range to the padded width and the value range to the padded height', () => {
    expect(s.x(0)).toBe(0);
    expect(s.x(100)).toBe(180);
    expect(s.y(1)).toBe(90);
    expect(s.y(1000)).toBe(10);
  });

  it('puts values on a log scale', () => {
    expect(s.y(Math.sqrt(1000))).toBeCloseTo(50, 10);
  });

  it('draws one path per series in order, starting with a move', () => {
    expect(s.paths).toEqual(['M0 90L90 63.3L180 10', 'M0 36.7L180 36.7']);
  });

  it('lists the powers of ten inside the range', () => {
    expect(s.decades).toEqual([1, 10, 100, 1000]);
    expect(sparkline([[[0, 3], [1, 40]]], box).decades).toEqual([10]);
  });
});
