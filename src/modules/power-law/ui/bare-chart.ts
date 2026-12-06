// Bare preview chart: prices, the three fitted lines, extremes and projections. No controls yet.
// Adapted from the RESEARCH §6 Chart.js spike; phase 4 moves the shared parts into src/lib/chart.
import { Chart, LinearScale, LineController, LineElement, LogarithmicScale, PointElement, type ChartDataset, type Plugin } from 'chart.js';
import { dateOf } from '../../../lib/time.ts';
import { bands } from '../model/bands.ts';
import type { Extreme, Params } from '../model/types.ts';
import type { Projection } from '../model/project.ts';

export interface BareChartData {
  params: Params;
  /** [t, close] for every day. */
  prices: [number, number][];
  extremes: (Extreme & { t: number })[];
  projections: (Projection & { t: number })[];
}

Chart.register(LineController, LineElement, PointElement, LogarithmicScale, LinearScale);

const COLORS = { price: '#888780', top: '#eb6834', fair: '#008300', bottom: '#2a78d6', excluded: '#b4b2a9' };
const tOfYear = (y: number) => (Date.UTC(y, 0, 1) - Date.UTC(2009, 0, 3)) / 86_400_000;
const X_MIN = tOfYear(2010);
const X_MAX = tOfYear(2051);
const YEARS = [2011, 2012, 2013, 2014, 2015, 2017, 2019, 2021, 2023, 2025, 2028, 2031, 2035, 2040, 2045, 2050].map(tOfYear);
const MOBILE_YEARS = [2011, 2013, 2016, 2020, 2025, 2035, 2050].map(tOfYear);

const fmtPrice = (p: number) => '$' + (p < 100 ? p.toFixed(2) : p < 1000 ? p.toFixed(1) : Math.round(p).toLocaleString('en-US'));
const fmtDate = (t: number) => new Date(`${dateOf(t)}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtYTick = (v: number) => {
  const e = Math.round(Math.log10(v));
  if (Math.abs(Math.log10(v) - e) > 1e-6) return null;
  return v < 1 ? `$${v.toFixed(-e)}` : `$${Math.round(v).toLocaleString('en-US')}`;
};

export function renderBareChart(container: HTMLElement, tip: HTMLElement, data: BareChartData) {
  const css = getComputedStyle(document.documentElement);
  const theme = { muted: css.getPropertyValue('--muted').trim(), grid: css.getPropertyValue('--grid').trim() };
  const line = bands(data.params);
  const firstFit = Math.min(...data.extremes.filter((e) => e.status !== 'excluded').map((e) => e.t));
  const lastData = data.prices.at(-1)![0];

  // Curves on a log grid; dashed outside the span of the data used for the fit.
  const grid = Array.from({ length: 400 }, (_, i) => Math.exp(Math.log(X_MIN) + ((Math.log(X_MAX) - Math.log(X_MIN)) * (i + 0.5)) / 400));
  const lines = [
    { key: 'top', label: 'Top line', color: COLORS.top, fn: line.top },
    { key: 'fair', label: 'Fair price', color: COLORS.fair, fn: line.fair },
    { key: 'bottom', label: 'Bottom line', color: COLORS.bottom, fn: line.bottom },
  ] as const;
  const outside = (x: number | null) => x !== null && (x < firstFit || x > lastData);

  const marker = (label: string, color: string, pts: { t: number; price: number }[], filled: boolean): ChartDataset<'line'> => ({
    label,
    data: pts.map((p) => ({ x: p.t, y: p.price })),
    showLine: false,
    pointRadius: 5,
    pointBorderWidth: 2,
    borderColor: color,
    backgroundColor: filled ? color : 'rgba(0,0,0,0)',
  });
  const ext = (kind: Extreme['kind'], status: Extreme['status']) => data.extremes.filter((e) => e.kind === kind && e.status === status);
  const markers = [
    { label: 'Cycle top', color: COLORS.top, pts: ext('top', 'confirmed'), filled: true },
    { label: 'Cycle bottom', color: COLORS.bottom, pts: ext('bottom', 'confirmed'), filled: true },
    { label: 'Provisional top', color: COLORS.top, pts: ext('top', 'provisional'), filled: false },
    { label: 'Provisional low', color: COLORS.bottom, pts: ext('bottom', 'provisional'), filled: false },
    { label: 'Excluded', color: COLORS.excluded, pts: data.extremes.filter((e) => e.status === 'excluded'), filled: true },
    { label: 'Projected top', color: COLORS.top, pts: data.projections.filter((p) => p.kind === 'top'), filled: false },
    { label: 'Projected bottom', color: COLORS.bottom, pts: data.projections.filter((p) => p.kind === 'bottom'), filled: false },
  ];

  const datasets: ChartDataset<'line'>[] = [
    { label: 'BTC price', data: data.prices.map(([x, y]) => ({ x, y })), borderColor: COLORS.price, borderWidth: 1.2, pointRadius: 0 },
    ...lines.map((l): ChartDataset<'line'> => ({
      label: l.label,
      data: grid.map((x) => ({ x, y: l.fn(x) })),
      borderColor: l.color,
      borderWidth: 2,
      pointRadius: 0,
      segment: { borderDash: (c) => (outside(c.p1.parsed.x) ? [6, 4] : undefined) },
    })),
    ...markers.filter((m) => m.pts.length).map((m) => marker(m.label, m.color, m.pts, m.filled)),
  ];

  // Tooltip by date (RESEARCH §6): snap to the nearest price day inside the data, else the cursor's day.
  const priceT = data.prices.map((p) => p[0]);
  const nearest = (t: number) => {
    let lo = 0;
    let hi = priceT.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (priceT[m]! <= t) lo = m;
      else hi = m;
    }
    return Math.abs(Math.log(t / priceT[lo]!)) <= Math.abs(Math.log(priceT[hi]! / t)) ? lo : hi;
  };
  const tooltipHtml = (cursor: number) => {
    const inData = cursor >= priceT[0]! / 1.01 && cursor <= lastData * 1.01;
    const i = inData ? nearest(cursor) : -1;
    const t = i >= 0 ? priceT[i]! : Math.round(cursor);
    const rows: [string, string, number][] = [];
    if (i >= 0) rows.push(['BTC price', COLORS.price, data.prices[i]![1]]);
    for (const l of lines) rows.push([l.label, l.color, l.fn(t)]);
    for (const m of markers) for (const p of m.pts) if (Math.abs(p.t - t) < 0.5) rows.push([m.label, m.color, p.price]);
    return `<div class="tt-title">${fmtDate(t)}</div>${rows.map(([label, color, v]) => `<div class="tt-row"><i style="background:${color}"></i>${label}: <b>${fmtPrice(v)}</b></div>`).join('')}`;
  };

  let cursorX: number | null = null;
  const dateTip: Plugin<'line'> = {
    id: 'dateTip',
    afterEvent(chart, args) {
      const e = args.event;
      const a = chart.chartArea;
      const inside = e.type !== 'mouseout' && e.x !== null && e.y !== null && e.x >= a.left && e.x <= a.right && e.y >= a.top && e.y <= a.bottom;
      cursorX = inside ? e.x : null;
      if (!inside) {
        tip.style.display = 'none';
      } else {
        tip.innerHTML = tooltipHtml(chart.scales.x!.getValueForPixel(e.x!)!);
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
      ctx.strokeStyle = theme.muted;
      ctx.beginPath();
      ctx.moveTo(cursorX, a.top);
      ctx.lineTo(cursorX, a.bottom);
      ctx.stroke();
      ctx.restore();
    },
  };

  const axis = { type: 'logarithmic' as const, grid: { color: theme.grid }, border: { color: theme.grid } };
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  return new Chart(canvas, {
    type: 'line',
    data: { datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      parsing: false,
      normalized: true,
      events: ['mousemove', 'mouseout', 'touchstart', 'touchmove'],
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: {
          ...axis,
          min: X_MIN,
          max: X_MAX,
          afterBuildTicks: (ax) => {
            ax.ticks = (ax.width < 600 ? MOBILE_YEARS : YEARS).map((value) => ({ value }));
          },
          ticks: { color: theme.muted, autoSkip: false, maxRotation: 0, callback: (v) => dateOf(Number(v)).slice(0, 4) },
        },
        y: { ...axis, ticks: { color: theme.muted, callback: (v) => fmtYTick(Number(v)) } },
      },
    },
    plugins: [dateTip],
  });
}
