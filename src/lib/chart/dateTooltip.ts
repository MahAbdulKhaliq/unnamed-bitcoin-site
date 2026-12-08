import type { Plugin } from 'chart.js';
import { canvasFont, inkOn } from './theme.ts';

/** Index of the value in ascending `sorted` closest to `t` on a log scale. */
export function nearestIndex(sorted: readonly number[], t: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  if (hi <= 0) return 0;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (sorted[m]! <= t) lo = m;
    else hi = m;
  }
  return Math.abs(Math.log(t / sorted[lo]!)) <= Math.abs(Math.log(sorted[hi]! / t)) ? lo : hi;
}

export interface DateTooltipOptions {
  /** The element the tooltip is positioned in (the chart's wrapper). */
  container: HTMLElement;
  tip: HTMLElement;
  /** Read at every draw, so the crosshair follows a light/dark switch. */
  crosshairColor: () => string;
  /** The tooltip's HTML for the x value under the cursor; `distance` gives a data point's distance from the cursor in pixels. */
  html: (x: number, distance: (x: number, y: number) => number) => string;
  /**
   * Labels on the axes at the cursor, as on a trading chart: the date under the bottom axis (the same day the tooltip
   * names) and the price at the cursor on the right axis, in dark text on the crosshair colour.
   */
  axisLabels?: { date: (x: number, distance: (x: number, y: number) => number) => string; price: (y: number) => string };
}

const LABEL_FONT = canvasFont(11, 600);
const LABEL_H = 18;

/**
 * A tooltip keyed to the date under the cursor rather than to the nearest point, so every series
 * shows its value on that day once (RESEARCH §6), with a vertical crosshair.
 */
export function dateTooltip({ container, tip, crosshairColor, html, axisLabels }: DateTooltipOptions): Plugin<'line'> & { crosshair(): { date: string; price: string } | null } {
  let cursorX: number | null = null;
  let cursorY: number | null = null;
  let labels: { date: string; price: string } | null = null;
  return {
    /** The axis labels drawn now, or null with no crosshair. */
    crosshair: () => (cursorX === null ? null : labels),
    id: 'dateTooltip',
    afterEvent(chart, args) {
      const e = args.event;
      // A lifted finger leaves the canvas too: keep a tapped tooltip until the next tap.
      if (e.type === 'mouseout' && (e.native as PointerEvent | null)?.pointerType === 'touch') return;
      const a = chart.chartArea;
      const inside = e.type !== 'mouseout' && e.x !== null && e.y !== null && e.x >= a.left && e.x <= a.right && e.y >= a.top && e.y <= a.bottom;
      cursorX = inside ? e.x : null;
      cursorY = inside ? e.y : null;
      if (!inside) {
        tip.style.display = 'none';
      } else {
        const [x, y] = [chart.scales.x!, chart.scales.y!];
        const distance = (vx: number, vy: number) => Math.hypot(x.getPixelForValue(vx) - e.x!, y.getPixelForValue(vy) - e.y!);
        tip.innerHTML = html(x.getValueForPixel(e.x!)!, distance);
        labels = axisLabels ? { date: axisLabels.date(x.getValueForPixel(e.x!)!, distance), price: axisLabels.price(y.getValueForPixel(e.y!)!) } : null;
        tip.style.display = 'block';
        const w = tip.offsetWidth;
        const W = container.clientWidth;
        tip.style.left = `${Math.max(0, Math.min(W - w, e.x! + 12 + w > W ? e.x! - w - 12 : e.x! + 12))}px`;
        tip.style.top = `${Math.max(0, e.y! - 10)}px`;
      }
      args.changed = true;
    },
    afterDatasetsDraw(chart) {
      if (cursorX === null) return;
      const { ctx, chartArea: a } = chart;
      ctx.save();
      ctx.strokeStyle = crosshairColor();
      ctx.beginPath();
      ctx.moveTo(cursorX, a.top);
      ctx.lineTo(cursorX, a.bottom);
      if (labels && cursorY !== null) {
        ctx.moveTo(a.left, cursorY);
        ctx.lineTo(a.right, cursorY);
      }
      ctx.stroke();
      ctx.restore();
    },
    afterDraw(chart) {
      if (cursorX === null || cursorY === null || !labels) return;
      const { ctx, chartArea: a } = chart;
      const yScale = chart.scales.y!;
      ctx.save();
      ctx.font = LABEL_FONT;
      ctx.textBaseline = 'middle';
      const box = (x: number, y: number, w: number, text: string, align: 'left' | 'center') => {
        const fill = crosshairColor();
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(x, y - LABEL_H / 2, w, LABEL_H, 2);
        ctx.fill();
        ctx.fillStyle = inkOn(fill);
        ctx.textAlign = align;
        ctx.fillText(text, align === 'center' ? x + w / 2 : x + 6, y + 0.5);
      };
      // The date below the plot, kept inside the canvas; the price on the right axis, over the tags.
      const dw = ctx.measureText(labels.date).width + 12;
      box(Math.min(Math.max(cursorX - dw / 2, 0), chart.width - dw), a.bottom + LABEL_H / 2 + 2, dw, labels.date, 'center');
      box(a.right + 1, cursorY, Math.max(yScale.right - a.right - 1, ctx.measureText(labels.price).width + 12), labels.price, 'left');
      ctx.restore();
    },
  };
}
