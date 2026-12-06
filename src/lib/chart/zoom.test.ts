import { describe, expect, test } from 'vitest';
import { X_MAX, X_MIN } from './yearTicks.ts';
import { clampSpan, isFull, panSpan, X_LIMITS, Y_LIMITS, zoomSpan, type Span } from './zoom.ts';

const logWidth = ([a, b]: Span) => Math.log(b) - Math.log(a);
/** Where a value sits across a span, 0 to 1, on the log scale. */
const at = ([a, b]: Span, v: number) => (Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a));

describe('zoomSpan', () => {
  test('keeps the focal value at the same place on the axis and scales the log width', () => {
    const span: Span = [1, 1e6];
    const out = zoomSpan(span, 100, 2, Y_LIMITS);
    expect(logWidth(out)).toBeCloseTo(logWidth(span) / 2, 9);
    expect(at(out, 100)).toBeCloseTo(at(span, 100), 9);
  });

  test('a factor below 1 zooms out, up to the full axis', () => {
    const out = zoomSpan([3000, 4000], 3500, 1e-6, X_LIMITS);
    expect(out[0]).toBeCloseTo(X_MIN, 6);
    expect(out[1]).toBeCloseTo(X_MAX, 6);
    expect(isFull(out, X_LIMITS)).toBe(true);
  });

  test('never narrower than 30 days on time or 5% on price', () => {
    const x = zoomSpan([6000, 6400], 6200, 1e6, X_LIMITS);
    expect(x[1] - x[0]).toBeCloseTo(30, 2);
    const y = zoomSpan([1e4, 1e5], 3e4, 1e6, Y_LIMITS);
    expect(y[1] / y[0]).toBeCloseTo(1.05, 9);
  });
});

describe('panSpan', () => {
  test('moves by a fraction of the log width and keeps the width', () => {
    const span: Span = [10, 1000];
    const out = panSpan(span, 0.5, Y_LIMITS);
    expect(out[0]).toBeCloseTo(100, 9);
    expect(out[1]).toBeCloseTo(10000, 9);
  });

  test('stops at the ends of the axis without changing the width', () => {
    const span: Span = [5000, 9000];
    const out = panSpan(span, 100, X_LIMITS);
    expect(out[1]).toBeCloseTo(X_MAX, 6);
    expect(logWidth(out)).toBeCloseTo(logWidth(span), 9);
    const back = panSpan(span, -100, X_LIMITS);
    expect(back[0]).toBeCloseTo(X_MIN, 6);
  });
});

describe('clampSpan', () => {
  test('orders a reversed span (a box dragged right to left)', () => {
    expect(clampSpan([1e5, 1e3], Y_LIMITS)).toEqual(clampSpan([1e3, 1e5], Y_LIMITS));
  });

  test('pulls a span that starts outside the axis back inside, keeping its width', () => {
    const out = clampSpan([1e-5, 1e-2], Y_LIMITS);
    expect(out[0]).toBeCloseTo(1e-3, 12);
    expect(logWidth(out)).toBeCloseTo(Math.log(1e3), 9);
  });

  test('a span wider than the axis becomes the whole axis', () => {
    expect(isFull(clampSpan([1, X_MAX * 10], X_LIMITS), X_LIMITS)).toBe(true);
  });
});
