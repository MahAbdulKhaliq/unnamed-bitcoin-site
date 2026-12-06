// Zoom and pan gestures for a log–log chart, as a Chart.js plugin that owns its listeners (like dateTooltip):
// mouse: left-drag a box, Ctrl/⌘ + wheel (or a trackpad pinch) at the cursor, middle-drag to pan, double-click to reset;
// touch: two-finger pinch and pan (one finger stays with the tooltip and the page scroll).
import type { Chart, Plugin } from 'chart.js';
import { clampSpan, panSpan, X_LIMITS, Y_LIMITS, zoomSpan, type Range, type Span } from './zoom.ts';

export interface ZoomInputOptions {
  /** Shows a new range. */
  zoom(range: Range): void;
  /** Back to the default view. */
  reset(): void;
  /** Outline colour of the drag box. */
  boxColor: () => string;
}

/** A drag shorter than this, in pixels, is a click; a box thinner than this zooms only the other axis. */
const CLICK_PX = 5;
const THIN_PX = 8;
/** Wheel delta to zoom factor: one notch (about 100) zooms by about 16%. */
const WHEEL_RATE = 0.0015;

export function zoomInput(o: ZoomInputOptions): Plugin<'line'> {
  let box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  let detach = () => {};

  return {
    id: 'zoomInput',
    afterInit(chart: Chart<'line'>) {
      const canvas = chart.canvas;
      const sx = () => chart.scales.x!;
      const sy = () => chart.scales.y!;
      const current = (): { x: Span; y: Span } => ({ x: [sx().min, sx().max], y: [sy().min, sy().max] });
      const area = () => chart.chartArea;
      const inside = (x: number, y: number) => x >= area().left && x <= area().right && y >= area().top && y <= area().bottom;
      const clampX = (x: number) => Math.min(Math.max(x, area().left), area().right);
      const clampY = (y: number) => Math.min(Math.max(y, area().top), area().bottom);
      const local = (clientX: number, clientY: number) => {
        const r = canvas.getBoundingClientRect();
        return { x: clientX - r.left, y: clientY - r.top };
      };
      /**
       * Zooms, then pans so the focal day sits back under the given pixel: a zoom changes the price labels' width,
       * which moves the plot's left edge and with it every x pixel.
       */
      const zoomKeeping = (range: Range, focalX: number, px: number) => {
        o.zoom(range);
        const drift = sx().getPixelForValue(focalX) - px;
        if (Math.abs(drift) > 0.5) o.zoom({ x: panSpan([sx().min, sx().max], drift / (area().right - area().left), X_LIMITS), y: range.y });
      };
      let pan: { x: number; y: number; start: { x: Span; y: Span } } | null = null;
      let pinch: { d0: number; mid0: { x: number; y: number }; fx: number; fy: number; start: { x: Span; y: Span } } | null = null;

      const down = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        const p = local(e.clientX, e.clientY);
        if (!inside(p.x, p.y)) return;
        if (e.button === 0) box = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
        else if (e.button === 1) {
          e.preventDefault();
          pan = { ...p, start: current() };
        } else return;
        canvas.setPointerCapture(e.pointerId);
      };
      const move = (e: PointerEvent) => {
        const p = local(e.clientX, e.clientY);
        if (box) {
          box.x1 = clampX(p.x);
          box.y1 = clampY(p.y);
          chart.draw();
        } else if (pan) {
          const { width, height } = { width: area().right - area().left, height: area().bottom - area().top };
          o.zoom({ x: panSpan(pan.start.x, -(p.x - pan.x) / width, X_LIMITS), y: panSpan(pan.start.y, (p.y - pan.y) / height, Y_LIMITS) });
        }
      };
      const up = () => {
        if (box) {
          const b = box;
          box = null;
          const dx = Math.abs(b.x1 - b.x0);
          const dy = Math.abs(b.y1 - b.y0);
          if (dx < CLICK_PX && dy < CLICK_PX) chart.draw();
          else {
            const cur = current();
            const xs: Span = dx >= THIN_PX ? [sx().getValueForPixel(b.x0)!, sx().getValueForPixel(b.x1)!] : cur.x;
            const ys: Span | null = dy >= THIN_PX ? [sy().getValueForPixel(b.y1)!, sy().getValueForPixel(b.y0)!] : null;
            o.zoom({ x: clampSpan(xs, X_LIMITS), y: ys && clampSpan(ys, Y_LIMITS) });
          }
        }
        pan = null;
      };
      const wheel = (e: WheelEvent) => {
        // A bare wheel scrolls the page past the chart; Ctrl/⌘ (and a trackpad pinch, which sets ctrlKey) zooms.
        if (!(e.ctrlKey || e.metaKey)) return;
        const p = local(e.clientX, e.clientY);
        if (!inside(p.x, p.y)) return;
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * WHEEL_RATE);
        const cur = current();
        const fx = sx().getValueForPixel(p.x)!;
        zoomKeeping({ x: zoomSpan(cur.x, fx, factor, X_LIMITS), y: zoomSpan(cur.y, sy().getValueForPixel(p.y)!, factor, Y_LIMITS) }, fx, p.x);
      };
      // The middle button's own default (autoscroll) starts on mousedown.
      const noAutoscroll = (e: MouseEvent) => {
        if (e.button === 1) e.preventDefault();
      };
      const twoFingers = (e: TouchEvent) => {
        const [a, b] = [e.touches[0]!, e.touches[1]!];
        const pa = local(a.clientX, a.clientY);
        const pb = local(b.clientX, b.clientY);
        return { d: Math.hypot(pa.x - pb.x, pa.y - pb.y), mid: { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 } };
      };
      const touchStart = (e: TouchEvent) => {
        if (e.touches.length !== 2) return;
        const { d, mid } = twoFingers(e);
        pinch = { d0: Math.max(d, 1), mid0: mid, fx: sx().getValueForPixel(mid.x)!, fy: sy().getValueForPixel(mid.y)!, start: current() };
      };
      const touchMove = (e: TouchEvent) => {
        if (!pinch || e.touches.length !== 2) return;
        e.preventDefault();
        const { d, mid } = twoFingers(e);
        const factor = d / pinch.d0;
        const width = area().right - area().left;
        const height = area().bottom - area().top;
        const x = panSpan(zoomSpan(pinch.start.x, pinch.fx, factor, X_LIMITS), -(mid.x - pinch.mid0.x) / width, X_LIMITS);
        const y = panSpan(zoomSpan(pinch.start.y, pinch.fy, factor, Y_LIMITS), (mid.y - pinch.mid0.y) / height, Y_LIMITS);
        zoomKeeping({ x, y }, pinch.fx, mid.x);
      };
      const touchEnd = (e: TouchEvent) => {
        if (e.touches.length < 2) pinch = null;
      };
      const dbl = () => o.reset();

      const on: [string, EventListener, AddEventListenerOptions?][] = [
        ['pointerdown', down as EventListener],
        ['pointermove', move as EventListener],
        ['pointerup', up],
        ['pointercancel', up],
        ['mousedown', noAutoscroll as EventListener],
        ['wheel', wheel as EventListener, { passive: false }],
        ['touchstart', touchStart as EventListener, { passive: true }],
        ['touchmove', touchMove as EventListener, { passive: false }],
        ['touchend', touchEnd as EventListener],
        ['dblclick', dbl],
      ];
      for (const [type, fn, opts] of on) canvas.addEventListener(type, fn, opts);
      detach = () => {
        for (const [type, fn] of on) canvas.removeEventListener(type, fn);
      };
    },
    afterDraw(chart) {
      if (!box) return;
      const { ctx } = chart;
      ctx.save();
      ctx.strokeStyle = o.boxColor();
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(Math.min(box.x0, box.x1) + 0.5, Math.min(box.y0, box.y1) + 0.5, Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0));
      ctx.restore();
    },
    afterDestroy() {
      detach();
    },
  };
}
