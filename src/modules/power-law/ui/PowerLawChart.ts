// Module 1's chart: price coloured by zone, the three lines, cycle markers, breaches, projections and (on request) the bootstrap range.
import type { ChartDataset, Plugin } from 'chart.js';
import { dateTooltip, nearestIndex } from '../../../lib/chart/dateTooltip.ts';
import { formatDate, formatPrice, formatPriceTick } from '../../../lib/chart/format.ts';
import { Chart } from '../../../lib/chart/setup.ts';
import { COLORS, readTheme } from '../../../lib/chart/theme.ts';
import { X_MAX, X_MIN, yearTicks } from '../../../lib/chart/yearTicks.ts';
import { dateOf, tOf } from '../../../lib/time.ts';
import { bands } from '../model/bands.ts';
import { projectCycles, type FutureHalving, type OffsetRange } from '../model/project.ts';
import type { BootstrapReport } from '../model/bootstrap.ts';
import type { Extreme } from '../model/types.ts';
import { breaches, priceZones, type Zone } from '../model/zones.ts';
import type { ProjectionSource, ViewState } from './urlState.ts';

export interface PowerLawChartData {
  /** [t, close] for every day. */
  prices: [number, number][];
  /** t of each past halving: breaches are counted per cycle. */
  halvings: number[];
  extremes: Extreme[];
  /** Future halvings and halving-to-extreme offsets for each projection source. */
  projections: Record<ProjectionSource, { futureHalvings: FutureHalving[]; offsets: Record<Extreme['kind'], OffsetRange> }>;
  /** The cycle bootstrap's p5/p50/p95 of each line, quarterly, for the latest fit. */
  bootstrap: BootstrapReport['points'];
}

/** What the viewer controls. */
export type ChartView = Pick<ViewState, 'params' | 'projection' | 'uncertainty'>;

const ZONE_COLOR: Record<Zone, string> = { early: COLORS.price, between: COLORS.price, above: COLORS.top, below: COLORS.bottom };
const LINES = [
  { label: 'Top line', color: COLORS.top, key: 'top' },
  { label: 'Fair price', color: COLORS.fair, key: 'fair' },
  { label: 'Bottom line', color: COLORS.bottom, key: 'bottom' },
] as const;
/** 400 samples, evenly spaced on the log x axis. */
const GRID = Array.from({ length: 400 }, (_, i) => Math.exp(Math.log(X_MIN) + ((Math.log(X_MAX) - Math.log(X_MIN)) * (i + 0.5)) / 400));

interface Marker {
  label: string;
  color: string;
  filled: boolean;
  style?: 'circle' | 'triangle';
  pts: { t: number; price: number; tag?: string; align?: 'left' | 'right' }[];
}

/** Everything drawn for one view. */
function scene(data: PowerLawChartData, { params: p, projection }: ChartView) {
  const line = bands(p);
  const zones = priceZones(data.prices, p);
  // Tag by year. When a year has two extremes of a kind (spring and autumn 2021), use month and year, set apart.
  const tagged = (e: Extreme, all: Extreme[]): Pick<Marker['pts'][number], 'tag' | 'align'> => {
    const same = all.filter((x) => x.date.slice(0, 4) === e.date.slice(0, 4));
    if (same.length === 1) return { tag: e.date.slice(0, 4) };
    return { tag: formatDate(tOf(e.date)).replace(/ \d+,/, ''), align: same[0] === e ? 'right' : 'left' };
  };
  const ext = (kind: Extreme['kind'], status: Extreme['status']) => {
    const all = data.extremes.filter((e) => e.kind === kind && e.status === status);
    return all.map((e) => ({ t: tOf(e.date), price: e.price, ...(status === 'provisional' ? { tag: 'provisional' } : tagged(e, all)) }));
  };
  const projections = projectCycles(p, data.projections[projection].futureHalvings, data.projections[projection].offsets).map((pr) => ({ ...pr, t: tOf(pr.date), tag: `${pr.date.slice(0, 4)} ${pr.kind}` }));
  const markers: Marker[] = [
    { label: 'Cycle top', color: COLORS.top, filled: true, pts: ext('top', 'confirmed') },
    { label: 'Cycle bottom', color: COLORS.bottom, filled: true, pts: ext('bottom', 'confirmed') },
    { label: 'Provisional top', color: COLORS.top, filled: false, pts: ext('top', 'provisional') },
    { label: 'Provisional low', color: COLORS.bottom, filled: false, pts: ext('bottom', 'provisional') },
    { label: 'Excluded', color: COLORS.excluded, filled: true, pts: data.extremes.filter((e) => e.status === 'excluded').map((e) => ({ t: tOf(e.date), price: e.price })) },
    { label: 'Breach', color: COLORS.top, filled: true, style: 'triangle', pts: breaches(data.prices, zones, data.halvings).map((i) => ({ t: data.prices[i]![0], price: data.prices[i]![1] })) },
    { label: 'Projected top', color: COLORS.top, filled: false, pts: projections.filter((x) => x.kind === 'top') },
    { label: 'Projected bottom', color: COLORS.bottom, filled: false, pts: projections.filter((x) => x.kind === 'bottom') },
  ];
  return { line, zones, markers, projections };
}

/** The bootstrap's p5 and p95 of a line at t, interpolated in log–log space between the quarterly points; null outside them. */
function rangeAt(points: PowerLawChartData['bootstrap'], key: 'top' | 'bottom', t: number): [number, number] | null {
  const j = points.findIndex((pt) => pt.t >= t);
  if (j < 0 || (j === 0 && points[0]!.t !== t)) return null;
  const b = points[j]!;
  if (b.t === t) return [b[key][0], b[key][2]];
  const a = points[j - 1]!;
  const w = Math.log(t / a.t) / Math.log(b.t / a.t);
  const mix = (q: 0 | 2) => Math.exp(Math.log(a[key][q]) * (1 - w) + Math.log(b[key][q]) * w);
  return [mix(0), mix(2)];
}

/** How close, in pixels, the cursor must be to a marker's centre for the tooltip to take its date: the marker plus a margin. */
const SNAP_PX = 8;

const RANGES = [
  { label: 'Top range, latest fit (p5–p95)', name: 'Top line', color: COLORS.top, key: 'top' },
  { label: 'Bottom range, latest fit (p5–p95)', name: 'Bottom line', color: COLORS.bottom, key: 'bottom' },
] as const;

export function createPowerLawChart(container: HTMLElement, tip: HTMLElement, data: PowerLawChartData, initial: ChartView) {
  let theme = readTheme();
  const firstFit = Math.min(...data.extremes.filter((e) => e.status !== 'excluded').map((e) => tOf(e.date)));
  const priceT = data.prices.map((x) => x[0]);
  const lastData = priceT.at(-1)!;
  const outside = (x: number | null) => x !== null && (x < firstFit || x > lastData);
  let view = initial;
  let s = scene(data, view);

  const datasets = (): ChartDataset<'line'>[] => [
    {
      label: 'BTC price',
      data: data.prices.map(([x, y]) => ({ x, y })),
      borderWidth: 1.3,
      pointRadius: 0,
      borderColor: COLORS.price,
      segment: { borderColor: (c) => ZONE_COLOR[s.zones[c.p1DataIndex]!] },
    },
    ...LINES.map((l): ChartDataset<'line'> => ({
      label: l.label,
      data: GRID.map((x) => ({ x, y: s.line[l.key](x) })),
      borderColor: l.color,
      borderWidth: 2,
      pointRadius: 0,
      segment: { borderDash: (c) => (outside(c.p1.parsed.x) ? [6, 4] : undefined) },
    })),
    ...s.markers
      .filter((m) => m.pts.length)
      .map((m): ChartDataset<'line'> => ({
        label: m.label,
        data: m.pts.map((pt) => ({ x: pt.t, y: pt.price })),
        showLine: false,
        pointStyle: m.style ?? 'circle',
        pointRadius: m.style === 'triangle' ? 6 : 5,
        pointBorderWidth: 2,
        borderColor: m.color,
        backgroundColor: m.filled ? m.color : 'rgba(0,0,0,0)',
      })),
    // The uncertainty toggle: dotted p5 and p95 of the top and bottom lines, with no fill between them.
    ...(view.uncertainty ? RANGES : []).flatMap((r) =>
      ([[0, 'p5'], [2, 'p95']] as const).map(([q, name]): ChartDataset<'line'> => ({
        label: `${r.name} ${name}`,
        data: data.bootstrap.map((pt) => ({ x: pt.t, y: pt[r.key][q] })),
        borderColor: r.color,
        borderWidth: 1.5,
        borderDash: [2, 3],
        pointRadius: 0,
      })),
    ),
  ];

  // Tooltip by date (RESEARCH §6): pointing at a marker (within SNAP_PX of it) takes its date, so its row can be
  // reached even when a pixel spans weeks; otherwise inside the price range snap to the nearest price day, outside
  // use the cursor's day.
  const markerAt = (distance: (x: number, y: number) => number) => {
    let best: number | null = null;
    let bestD = SNAP_PX;
    for (const m of s.markers) {
      for (const pt of m.pts) {
        const d = distance(pt.t, pt.price);
        if (d <= bestD) [best, bestD] = [Math.round(pt.t), d];
      }
    }
    return best;
  };
  const tooltipHtml = (cursor: number, distance: (x: number, y: number) => number) => {
    const snapped = markerAt(distance);
    const inData = cursor >= priceT[0]! - 0.5 && cursor <= lastData + 0.5;
    const i = snapped !== null ? priceT.indexOf(snapped) : inData ? nearestIndex(priceT, cursor) : -1;
    const t = snapped ?? (i >= 0 ? priceT[i]! : Math.round(cursor));
    const rows: [string, string, number][] = [];
    if (i >= 0) rows.push(['BTC price', ZONE_COLOR[s.zones[i]!], data.prices[i]![1]]);
    for (const l of LINES) rows.push([l.label, l.color, s.line[l.key](t)]);
    for (const m of s.markers) for (const pt of m.pts) if (Math.round(pt.t) === Math.round(t)) rows.push([m.label, m.color, pt.price]);
    const row = (label: string, color: string, value: string) => `<div class="tt-row"><i style="background:${color}"></i>${label}: <b>${value}</b></div>`;
    let body = rows.map(([label, color, v]) => row(label, color, formatPrice(v))).join('');
    for (const r of view.uncertainty ? RANGES : []) {
      const range = rangeAt(data.bootstrap, r.key, t);
      if (range) body += row(r.label, r.color, `${formatPrice(range[0])}–${formatPrice(range[1])}`);
    }
    return `<div class="tt-title">${formatDate(t)}</div>${body}`;
  };

  // Range whiskers for projections, and small labels on the markers. Lines and text only: no shaded areas.
  const annotations: Plugin<'line'> = {
    id: 'powerLawAnnotations',
    afterDatasetsDraw(chart) {
      const { ctx, scales } = chart;
      const x = scales.x!;
      const y = scales.y!;
      ctx.save();
      ctx.lineWidth = 1.5;
      for (const pr of s.projections) {
        const py = y.getPixelForValue(pr.price);
        const [x0, x1] = [x.getPixelForValue(tOf(pr.earliest)), x.getPixelForValue(tOf(pr.latest))];
        ctx.strokeStyle = pr.kind === 'top' ? COLORS.top : COLORS.bottom;
        ctx.beginPath();
        ctx.moveTo(x0, py);
        ctx.lineTo(x1, py);
        for (const xx of [x0, x1]) {
          ctx.moveTo(xx, py - 4);
          ctx.lineTo(xx, py + 4);
        }
        ctx.stroke();
      }
      ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillStyle = theme.text2;
      for (const m of s.markers) {
        const above = m.label.includes('top');
        for (const pt of m.pts) {
          if (!pt.tag) continue;
          ctx.textAlign = pt.align ?? 'center';
          ctx.textBaseline = above ? 'bottom' : 'top';
          ctx.fillText(pt.tag, x.getPixelForValue(pt.t), y.getPixelForValue(pt.price) + (above ? -9 : 9));
        }
      }
      ctx.restore();
    },
  };

  const axis = { type: 'logarithmic' as const, grid: { color: theme.grid }, border: { color: theme.grid } };
  const canvas = document.createElement('canvas');
  // A sideways drag reads the chart instead of panning the page, so the browser never cancels the pointer mid-drag.
  canvas.style.touchAction = 'pan-y';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Bitcoin price with the fitted fair, top and bottom lines on log–log axes');
  container.appendChild(canvas);
  const chart = new Chart(canvas, {
    type: 'line',
    data: { datasets: datasets() },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      parsing: false,
      normalized: true,
      // Pointer events carry the pointer type, which the tooltip needs to tell a lifted finger from a mouse leaving.
      // touchmove keeps a dragging finger moving the tooltip: the browser cancels the pointer once the page pans.
      events: ['pointermove', 'pointerdown', 'pointerleave', 'touchmove'],
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: {
          ...axis,
          min: X_MIN,
          max: X_MAX,
          afterBuildTicks: (ax) => {
            ax.ticks = yearTicks(ax.chart.width).map((value) => ({ value }));
          },
          ticks: { color: theme.muted, autoSkip: false, maxRotation: 0, callback: (v) => dateOf(Number(v)).slice(0, 4) },
        },
        y: { ...axis, ticks: { color: theme.muted, callback: (v) => formatPriceTick(Number(v)) } },
      },
    },
    plugins: [dateTooltip({ container, tip, crosshairColor: () => theme.muted, html: tooltipHtml }), annotations],
  });

  // A light/dark switch changes the CSS variables; re-read them and repaint, so the axes never keep the old scheme.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    theme = readTheme();
    const { x: sx, y: sy } = chart.options.scales as Record<'x' | 'y', { grid: { color: string }; border: { color: string }; ticks: { color: string } }>;
    for (const sc of [sx, sy]) {
      sc.grid.color = theme.grid;
      sc.border.color = theme.grid;
      sc.ticks.color = theme.muted;
    }
    chart.update('none');
  });

  return {
    chart,
    /** Redraws everything that depends on the view: lines, price colours, breaches, projections and ranges. */
    update(next: ChartView) {
      view = next;
      s = scene(data, view);
      chart.data.datasets = datasets();
      chart.update('none');
    },
    /** The colour the close on day t is drawn in, for checks. */
    colourOn: (t: number) => ZONE_COLOR[s.zones[priceT.indexOf(t)]!],
  };
}
export type PowerLawChart = ReturnType<typeof createPowerLawChart>;
