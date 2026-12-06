// Collision-free placement for small chart labels: greedy, in priority order, each label trying a fixed list of spots
// around its anchor and taking the first that stays inside the area and clear of every obstacle and placed label.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelRequest {
  id: string;
  text: string;
  anchor: { x: number; y: number };
  w: number;
  h: number;
  /** The side tried first: above for tops, below for bottoms. */
  side: 'above' | 'below';
  /** Lower goes first, so it gets the better spot. */
  priority: number;
  /** An alignment to try first: 'right' ends the label at the anchor, 'left' starts it there. */
  align?: 'left' | 'right';
}

export interface PlacedLabel extends Box {
  id: string;
  text: string;
}

export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const inside = (b: Box, a: Box) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

/** The spots one label tries, best first: its side (centred, then shifted), the other side, then beside the anchor. */
function candidates({ anchor: { x, y }, w, h, side, align }: LabelRequest, offset: number, area: Box): Box[] {
  const xs = { center: x - w / 2, right: x - w, left: x };
  const order = align ? [xs[align], xs.center, xs[align === 'left' ? 'right' : 'left']] : [xs.center, xs.right, xs.left];
  // Near an edge, also try sliding the label just inside it, keeping it on the anchor's side.
  const clampX = (bx: number) => Math.min(Math.max(bx, area.x), area.x + area.w - w);
  const row = (top: number) => [...order, clampX(xs.center)].map((bx) => ({ x: bx, y: top, w, h }));
  const above = row(y - offset - h);
  const below = row(y + offset);
  const beside = [
    { x: x + offset, y: y - h / 2, w, h },
    { x: x - offset - w, y: y - h / 2, w, h },
  ];
  return [...(side === 'above' ? [...above, ...below] : [...below, ...above]), ...beside];
}

/** Places what fits. A label with no free spot is left out; the caller keeps its marker and tooltip. */
export function placeLabels(requests: readonly LabelRequest[], { area, obstacles, offset }: { area: Box; obstacles: readonly Box[]; offset: number }): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  const sorted = [...requests].sort((a, b) => a.priority - b.priority);
  for (const r of sorted) {
    const spot = candidates(r, offset, area).find((c) => inside(c, area) && !obstacles.some((o) => overlaps(c, o)) && !placed.some((p) => overlaps(c, p)));
    if (spot) placed.push({ id: r.id, text: r.text, ...spot });
  }
  return placed;
}
