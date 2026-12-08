// Price tags on the right axis, like a trading chart's: a filled label per series at its latest value, stacked in
// order when they would overlap, plus an optional dotted guide across the plot. Tags sit outside the plot area,
// so nothing is filled inside it.
import type { Chart, Plugin } from 'chart.js';
import { canvasFont } from './theme.ts';

export interface AxisTag {
  id: string;
  value: number;
  text: string;
  /** The tag's fill; the text is dark on it. */
  color: string;
}

export interface PlacedTag extends AxisTag {
  /** The tag's vertical centre in canvas pixels, after stacking. */
  y: number;
}

export const TAG_H = 18;
const TAG_FONT = canvasFont(11, 600);
const TAG_INK = '#0b0e11';

/**
 * Stacks tags in value order (highest at the top) so that none overlap, moving each as little as it can, and keeps
 * them inside [top, bottom]. `ys` are the wanted centres, sorted ascending (top of the canvas first).
 */
export function stack(ys: number[], h: number, top: number, bottom: number): number[] {
  const out = ys.map((y) => Math.min(Math.max(y, top + h / 2), bottom - h / 2));
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i]!, out[i - 1]! + h);
  // Pushed past the bottom: settle upwards from there.
  if (out.length && out.at(-1)! > bottom - h / 2) {
    out[out.length - 1] = bottom - h / 2;
    for (let i = out.length - 2; i >= 0; i--) out[i] = Math.min(out[i]!, out[i + 1]! - h);
  }
  return out;
}

export function axisTags(opts: { tags: () => AxisTag[]; guide?: () => { value: number; color: string } | null }) {
  let placed: PlacedTag[] = [];
  /** The guide drawn last time, or null when none was. */
  let drawnGuide: { value: number; color: string } | null = null;
  const plugin: Plugin<'line'> = {
    id: 'axisTags',
    afterDatasetsDraw(chart: Chart<'line'>) {
      drawnGuide = null;
      const g = opts.guide?.();
      if (!g) return;
      const { ctx, chartArea: a } = chart;
      const y = chart.scales.y!.getPixelForValue(g.value);
      if (!(y >= a.top && y <= a.bottom)) return;
      drawnGuide = g;
      ctx.save();
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(a.left, Math.round(y) + 0.5);
      ctx.lineTo(a.right, Math.round(y) + 0.5);
      ctx.stroke();
      ctx.restore();
    },
    afterDraw(chart: Chart<'line'>) {
      const { ctx, chartArea: a } = chart;
      const scale = chart.scales.y!;
      const visible = opts
        .tags()
        .map((t) => ({ ...t, y: scale.getPixelForValue(t.value) }))
        .filter((t) => Number.isFinite(t.y) && t.y >= a.top && t.y <= a.bottom)
        .sort((p, q) => p.y - q.y);
      const ys = stack(visible.map((t) => t.y), TAG_H, a.top, a.bottom);
      placed = visible.map((t, i) => ({ ...t, y: ys[i]! }));
      ctx.save();
      ctx.font = TAG_FONT;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const x = a.right + 1;
      const w = Math.max(scale.right - x, 0);
      for (const t of placed) {
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.roundRect(x, t.y - TAG_H / 2, w, TAG_H, 2);
        ctx.fill();
        ctx.fillStyle = TAG_INK;
        ctx.fillText(t.text, x + 6, t.y + 0.5);
      }
      ctx.restore();
    },
  };
  return { plugin, placed: () => placed, guide: () => drawnGuide };
}
