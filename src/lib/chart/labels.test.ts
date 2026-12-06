import { describe, expect, test } from 'vitest';
import { overlaps, placeLabels, type Box, type LabelRequest } from './labels.ts';

const AREA: Box = { x: 0, y: 0, w: 400, h: 300 };
const req = (id: string, x: number, y: number, extra: Partial<LabelRequest> = {}): LabelRequest => ({ id, text: id, anchor: { x, y }, w: 40, h: 12, side: 'above', priority: 0, ...extra });
const inside = (b: Box, a: Box) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

describe('placeLabels', () => {
  test('a lone label sits centred on its preferred side, clear of its anchor', () => {
    const [p] = placeLabels([req('a', 200, 150)], { area: AREA, obstacles: [], offset: 9 });
    expect(p).toMatchObject({ id: 'a', x: 180, y: 150 - 9 - 12, w: 40, h: 12 });
    const [q] = placeLabels([req('b', 200, 150, { side: 'below' })], { area: AREA, obstacles: [], offset: 9 });
    expect(q!.y).toBe(150 + 9);
  });

  test('crowded anchors never produce overlapping boxes, and every box stays inside the area', () => {
    const many = Array.from({ length: 30 }, (_, i) => req(`l${i}`, 20 + ((i * 37) % 360), 20 + ((i * 53) % 260), { side: i % 2 ? 'above' : 'below' }));
    const placed = placeLabels(many, { area: AREA, obstacles: [], offset: 9 });
    expect(placed.length).toBeGreaterThan(0);
    for (const a of placed) {
      expect(inside(a, AREA)).toBe(true);
      for (const b of placed) if (a !== b) expect(overlaps(a, b)).toBe(false);
    }
  });

  test('two labels on the same spot: the higher priority keeps the first choice, the other moves or drops', () => {
    const placed = placeLabels([req('low', 200, 150, { priority: 2 }), req('high', 200, 150, { priority: 0 })], { area: AREA, obstacles: [], offset: 9 });
    expect(placed[0]).toMatchObject({ id: 'high', x: 180, y: 129 });
    const low = placed.find((p) => p.id === 'low');
    if (low) expect(overlaps(low, placed[0]!)).toBe(false);
  });

  test('labels avoid obstacles such as markers', () => {
    const marker: Box = { x: 170, y: 120, w: 60, h: 25 };
    const [p] = placeLabels([req('a', 200, 150)], { area: AREA, obstacles: [marker], offset: 9 });
    expect(overlaps(p!, marker)).toBe(false);
  });

  test('a label with no room anywhere is dropped', () => {
    const wall: Box = { x: 0, y: 0, w: 400, h: 300 };
    expect(placeLabels([req('a', 200, 150)], { area: AREA, obstacles: [wall], offset: 9 })).toEqual([]);
  });

  test('a label near the edge shifts inward instead of leaving the area', () => {
    const [p] = placeLabels([req('edge', 5, 150)], { area: AREA, obstacles: [], offset: 9 });
    expect(inside(p!, AREA)).toBe(true);
    expect(p!.y).toBe(129);
  });

  test('a preferred alignment is tried first (spring and autumn of one year set apart)', () => {
    const [r] = placeLabels([req('apr', 200, 150, { align: 'right' })], { area: AREA, obstacles: [], offset: 9 });
    expect(r!.x + r!.w).toBe(200);
    const [l] = placeLabels([req('nov', 200, 150, { align: 'left' })], { area: AREA, obstacles: [], offset: 9 });
    expect(l!.x).toBe(200);
  });
});
