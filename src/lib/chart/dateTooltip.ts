import type { Plugin } from 'chart.js';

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
}

/**
 * A tooltip keyed to the date under the cursor rather than to the nearest point, so every series
 * shows its value on that day once (RESEARCH §6), with a vertical crosshair.
 */
export function dateTooltip({ container, tip, crosshairColor, html }: DateTooltipOptions): Plugin<'line'> {
  let cursorX: number | null = null;
  return {
    id: 'dateTooltip',
    afterEvent(chart, args) {
      const e = args.event;
      // A lifted finger leaves the canvas too: keep a tapped tooltip until the next tap.
      if (e.type === 'mouseout' && (e.native as PointerEvent | null)?.pointerType === 'touch') return;
      const a = chart.chartArea;
      const inside = e.type !== 'mouseout' && e.x !== null && e.y !== null && e.x >= a.left && e.x <= a.right && e.y >= a.top && e.y <= a.bottom;
      cursorX = inside ? e.x : null;
      if (!inside) {
        tip.style.display = 'none';
      } else {
        const [x, y] = [chart.scales.x!, chart.scales.y!];
        tip.innerHTML = html(x.getValueForPixel(e.x!)!, (vx, vy) => Math.hypot(x.getPixelForValue(vx) - e.x!, y.getPixelForValue(vy) - e.y!));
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
      ctx.stroke();
      ctx.restore();
    },
  };
}
