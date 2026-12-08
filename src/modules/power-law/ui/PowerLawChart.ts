// Module 1's chart: price coloured by zone, the three lines, cycle markers, breaches, projections and (on request) the bootstrap range.
import type { ChartDataset, Plugin } from 'chart.js';
import { axisTags } from '../../../lib/chart/axisTags.ts';
import { dateTooltip, nearestIndex } from '../../../lib/chart/dateTooltip.ts';
import { formatDate, formatPrice, formatPriceTick } from '../../../lib/chart/format.ts';
import { logTicks } from '../../../lib/chart/logTicks.ts';
import { Chart } from '../../../lib/chart/setup.ts';
import { placeLabels, type Box, type LabelRequest, type PlacedLabel } from '../../../lib/chart/labels.ts';
import { canvasFont, COLORS, readTheme } from '../../../lib/chart/theme.ts';
import { MOBILE_BREAKPOINT, X_MAX, X_MIN, tickLabels, ticksFor } from '../../../lib/chart/yearTicks.ts';
import { clampSpan, isFull, X_LIMITS, Y_LIMITS, type Range, type Span } from '../../../lib/chart/zoom.ts';
import { zoomInput } from '../../../lib/chart/zoomInput.ts';
import { tOf } from '../../../lib/time.ts';
import { bands } from '../model/bands.ts';
import { projectCycles, type FutureHalving, type OffsetRange } from '../model/project.ts';
import type { BootstrapReport } from '../model/bootstrap.ts';
import type { Extreme } from '../model/types.ts';
import { breaches, priceZones, type Zone } from '../model/zones.ts';
import { aggregate, isUp, PERIODS, slotOf, type Bar, type CandlePeriod, type ChartCandle } from './candles.ts';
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
export type ChartView = Pick<ViewState, 'params' | 'projection' | 'uncertainty' | 'candles' | 'candleSize'>;

export type { ChartCandle } from './candles.ts';
/** Days or weeks are drawn only at least this wide in pixels: zoomed out, they merge into weeks, then months (however narrow). */
export const CANDLE_MIN_PX = 3;

const ZONE_COLOR: Record<Zone, string> = { early: COLORS.price, between: COLORS.price, above: COLORS.top, below: COLORS.bottom };
const LINES = [
  { label: 'Top line', color: COLORS.top, key: 'top' },
  { label: 'Fair price', color: COLORS.fair, key: 'fair' },
  { label: 'Bottom line', color: COLORS.bottom, key: 'bottom' },
] as const;
/** 400 samples of a time span, evenly spaced on the log x axis. Resampled for each zoom, so the lines stay smooth. */
const grid = ([a, b]: Span) => Array.from({ length: 400 }, (_, i) => Math.exp(Math.log(a) + ((Math.log(b) - Math.log(a)) * (i + 0.5)) / 400));
const FULL_X: Span = [X_MIN, X_MAX];

/** What a legend toggle hides: a line, or a family of markers (whiskers are the projected date ranges). */
export type ChartGroup = 'top' | 'fair' | 'bottom' | 'extremes' | 'hollow' | 'breach' | 'whiskers' | 'excluded' | 'halvings';

interface Marker {
  label: string;
  group: ChartGroup;
  color: string;
  filled: boolean;
  style?: 'circle' | 'triangle';
  /** Where its labels go first and how early they claim space (lower first). Unlabelled markers have none. */
  labels?: { side: 'above' | 'below'; priority: number };
  pts: { t: number; price: number; tag?: string; short?: string; align?: 'left' | 'right' }[];
}

/** Everything drawn for one view. */
function scene(data: PowerLawChartData, { params: p, projection }: ChartView) {
  const line = bands(p);
  const zones = priceZones(data.prices, p);
  // Tag by year. When a year has two extremes of a kind (spring and autumn 2021), use month and year, set apart.
  const tagged = (e: Extreme, all: Extreme[]): Pick<Marker['pts'][number], 'tag' | 'short' | 'align'> => {
    const same = all.filter((x) => x.date.slice(0, 4) === e.date.slice(0, 4));
    if (same.length === 1) return { tag: e.date.slice(0, 4) };
    const tag = formatDate(tOf(e.date)).replace(/ \d+,/, '');
    // Narrow charts: "Apr ’21".
    return { tag, short: tag.replace(/ \d{2}(\d{2})$/, ' ’$1'), align: same[0] === e ? 'right' : 'left' };
  };
  const ext = (kind: Extreme['kind'], status: Extreme['status']) => {
    const all = data.extremes.filter((e) => e.kind === kind && e.status === status);
    return all.map((e) => ({ t: tOf(e.date), price: e.price, ...(status === 'provisional' ? { tag: 'provisional' } : tagged(e, all)) }));
  };
  const projections = projectCycles(p, data.projections[projection].futureHalvings, data.projections[projection].offsets).map((pr) => ({ ...pr, t: tOf(pr.date), tag: `${pr.date.slice(0, 4)} ${pr.kind}`, short: `’${pr.date.slice(2, 4)} ${pr.kind === 'top' ? 'top' : 'low'}` }));
  const markers: Marker[] = [
    { label: 'Cycle top', group: 'extremes', color: COLORS.top, filled: true, labels: { side: 'above', priority: 0 }, pts: ext('top', 'confirmed') },
    { label: 'Cycle bottom', group: 'extremes', color: COLORS.bottom, filled: true, labels: { side: 'below', priority: 0 }, pts: ext('bottom', 'confirmed') },
    { label: 'Provisional top', group: 'hollow', color: COLORS.top, filled: false, labels: { side: 'above', priority: 1 }, pts: ext('top', 'provisional') },
    { label: 'Provisional low', group: 'hollow', color: COLORS.bottom, filled: false, labels: { side: 'below', priority: 1 }, pts: ext('bottom', 'provisional') },
    { label: 'Excluded', group: 'excluded', color: COLORS.excluded, filled: true, pts: data.extremes.filter((e) => e.status === 'excluded').map((e) => ({ t: tOf(e.date), price: e.price })) },
    { label: 'Breach', group: 'breach', color: COLORS.top, filled: true, style: 'triangle', pts: breaches(data.prices, zones, data.halvings).map((i) => ({ t: data.prices[i]![0], price: data.prices[i]![1] })) },
    { label: 'Projected top', group: 'hollow', color: COLORS.top, filled: false, labels: { side: 'above', priority: 2 }, pts: projections.filter((x) => x.kind === 'top') },
    { label: 'Projected bottom', group: 'hollow', color: COLORS.bottom, filled: false, labels: { side: 'below', priority: 2 }, pts: projections.filter((x) => x.kind === 'bottom') },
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
/** Marker radius: a step smaller on narrow charts, where markers sit closer together. Never above SNAP_PX. */
const markerRadius = (chartWidth: number, triangle: boolean) => (chartWidth < MOBILE_BREAKPOINT ? 4 : 5) + (triangle ? 1 : 0);
const LABEL_FONT = canvasFont(11, 450);
const LABEL_H = 13;
/** Gap from a marker's centre to its label. */
const LABEL_OFFSET = 9;

const RANGES = [
  { label: 'Top range, latest fit (p5–p95)', name: 'Top line', color: COLORS.top, key: 'top' },
  { label: 'Bottom range, latest fit (p5–p95)', name: 'Bottom line', color: COLORS.bottom, key: 'bottom' },
] as const;

export function createPowerLawChart(
  container: HTMLElement,
  tip: HTMLElement,
  data: PowerLawChartData,
  initial: ChartView,
  opts: { onZoom?: (zoomed: boolean) => void; onCandles?: (period: CandlePeriod | null) => void } = {},
) {
  let theme = readTheme();
  const firstFit = Math.min(...data.extremes.filter((e) => e.status !== 'excluded').map((e) => tOf(e.date)));
  /** The committed closes plus any fetched live after them. The fit, and so the dashes, still end at the committed data. */
  let all = data;
  let priceT = data.prices.map((x) => x[0]);
  const fitEnd = priceT.at(-1)!;
  const outside = (x: number | null) => x !== null && (x < firstFit || x > fitEnd);
  /** The latest reference rate, drawn after the last close; t is fractional (the time of day). */
  let live: { t: number; price: number } | null = null;
  let view = initial;
  let s = scene(all, view);
  /** Groups the reader switched off in the legend. */
  let hidden = new Set<ChartGroup>();
  const lines = () => LINES.filter((l) => !hidden.has(l.key));
  const markers = () => s.markers.filter((m) => !hidden.has(m.group));
  const whiskers = () => (hidden.has('whiskers') ? [] : s.projections);
  /** Halving days, past then estimated ahead (from the projection source), as vertical guides. */
  const halvingDays = () =>
    hidden.has('halvings') ? [] : [...data.halvings.map((t) => ({ t, estimated: false })), ...data.projections[view.projection].futureHalvings.map((h) => ({ t: tOf(h.date), estimated: true }))];
  /** The labels drawn last time, in canvas pixels, for checks. */
  let placed: PlacedLabel[] = [];
  /** The zoomed view, or null for the default one (the whole axis, price fitted by Chart.js). */
  let range: Range | null = null;
  const xSpan = () => range?.x ?? FULL_X;
  /** Bitstamp's daily candles by t, once loaded, and the same merged into weeks and months, with each day's bar. */
  let daily = new Map<number, ChartCandle>();
  let bars = {} as Record<CandlePeriod, { list: Bar[]; byDay: Map<number, Bar> }>;
  /** The last candle day. */
  let candleEnd = -Infinity;
  /** The candles drawn now (switched on and wide enough), or null for the close line. */
  let period: CandlePeriod | null = null;
  /** The pixel width of the last visible slot of a period: the narrowest, since time narrows to the right on a log axis. */
  const slotPx = (p: CandlePeriod) => {
    const [a, b] = xSpan();
    const [start, days] = slotOf(Math.min(Math.floor(b), candleEnd), p);
    const { left, right } = chart.chartArea;
    return ((right - left) * Math.log((start + days - 0.5) / (start - 0.5))) / Math.log(b / a);
  };
  /** If candles are on: the size the reader chose, or on 'auto' the finest whose candles are wide enough to read, else months however narrow. */
  const pickPeriod = () =>
    !view.candles || daily.size === 0 ? null : view.candleSize !== 'auto' ? view.candleSize : (PERIODS.find((p) => slotPx(p) >= CANDLE_MIN_PX) ?? 'month');
  const candleColor = (k: Bar) => (isUp(k) ? COLORS.up : COLORS.down);
  const barsIn = ([a, b]: Span) => (period ? bars[period].list.filter((k) => k.t + k.days - 0.5 >= a && k.t - 0.5 <= b) : []);

  /** A price span that shows everything drawn inside a time span, with a little room above and below. */
  const fitY = ([a, b]: Span): Span => {
    const ys: number[] = [];
    for (const [t, y] of all.prices) if (t >= a && t <= b) ys.push(y);
    if (live && live.t >= a && live.t <= b) ys.push(live.price);
    for (const k of barsIn([a, b])) ys.push(k.h, k.l);
    for (const l of lines()) ys.push(s.line[l.key](a), s.line[l.key](b));
    for (const m of markers()) for (const pt of m.pts) if (pt.t >= a && pt.t <= b) ys.push(pt.price);
    const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
    const pad = Math.exp(Math.max(Math.log(hi / lo), Math.log(1.1)) * 0.06);
    return clampSpan([lo / pad, hi * pad], Y_LIMITS);
  };

  const datasets = (): ChartDataset<'line'>[] => [
    {
      label: 'BTC price',
      data: all.prices.map(([x, y]) => ({ x, y })),
      borderWidth: 1.3,
      pointRadius: 0,
      borderColor: COLORS.price,
      // Where candles are drawn they stand in for the line; a close with no candle (a live close Bitstamp lacks) keeps it.
      segment: { borderColor: (c) => (period && daily.has(c.p1.parsed.x ?? NaN) ? 'rgba(0,0,0,0)' : ZONE_COLOR[s.zones[c.p1DataIndex]!]) },
    },
    // The live price: a hollow point, linked to the last close by a dotted line (it is not a close yet).
    ...(live
      ? [
          {
            label: 'Live price',
            data: [{ x: priceT.at(-1)!, y: all.prices.at(-1)![1] }, { x: live.t, y: live.price }],
            borderColor: COLORS.price,
            borderWidth: 1.3,
            borderDash: [2, 3],
            pointRadius: (c: { dataIndex: number; chart: { width: number } }) => (c.dataIndex === 1 ? markerRadius(c.chart.width, false) : 0),
            pointBorderWidth: 2,
            pointBorderColor: COLORS.price,
            pointBackgroundColor: 'rgba(0,0,0,0)',
          } satisfies ChartDataset<'line'>,
        ]
      : []),
    ...lines().map((l): ChartDataset<'line'> => ({
      label: l.label,
      data: grid(xSpan()).map((x) => ({ x, y: s.line[l.key](x) })),
      borderColor: l.color,
      borderWidth: 2,
      pointRadius: 0,
      segment: { borderDash: (c) => (outside(c.p1.parsed.x) ? [6, 4] : undefined) },
    })),
    ...markers()
      .filter((m) => m.pts.length)
      .map((m): ChartDataset<'line'> => ({
        label: m.label,
        data: m.pts.map((pt) => ({ x: pt.t, y: pt.price })),
        showLine: false,
        pointStyle: m.style ?? 'circle',
        pointRadius: (c) => markerRadius(c.chart.width, m.style === 'triangle'),
        pointBorderWidth: 2,
        borderColor: m.color,
        backgroundColor: m.filled ? m.color : 'rgba(0,0,0,0)',
      })),
    // The uncertainty toggle: dotted p5 and p95 of the top and bottom lines, with no fill between them.
    ...(view.uncertainty ? RANGES.filter((r) => !hidden.has(r.key)) : []).flatMap((r) =>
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
    for (const m of markers()) {
      for (const pt of m.pts) {
        const d = distance(pt.t, pt.price);
        if (d <= bestD) [best, bestD] = [Math.round(pt.t), d];
      }
    }
    if (live && distance(live.t, live.price) <= bestD) best = Math.floor(live.t);
    return best;
  };
  /** The day the tooltip and the crosshair's date label name, and its index among the closes (-1 for none). */
  const dayAt = (cursor: number, distance: (x: number, y: number) => number) => {
    const snapped = markerAt(distance);
    const inData = cursor >= priceT[0]! - 0.5 && cursor <= priceT.at(-1)! + 0.5;
    const i = snapped !== null ? priceT.indexOf(snapped) : inData ? nearestIndex(priceT, cursor) : -1;
    return { i, t: snapped ?? (i >= 0 ? priceT[i]! : Math.round(cursor)) };
  };
  const tooltipHtml = (cursor: number, distance: (x: number, y: number) => number) => {
    const { i, t } = dayAt(cursor, distance);
    const rows: [string, string, number][] = [];
    if (i >= 0) rows.push(['BTC price', ZONE_COLOR[s.zones[i]!], all.prices[i]![1]]);
    if (live && Math.floor(live.t) === t) rows.push(['Live price', COLORS.price, live.price]);
    const k = period ? bars[period].byDay.get(t) : undefined;
    if (k) {
      // A merged candle names its slot ("Bitstamp week open"), so its values are not read as the hovered day's.
      const name = period === 'day' ? 'Bitstamp' : `Bitstamp ${period}`;
      const sofar = k.partial ? ' (so far)' : '';
      const color = candleColor(k);
      rows.push([`${name} open`, color, k.o], [`${name} high${sofar}`, color, k.h], [`${name} low${sofar}`, color, k.l], [`${name} close${sofar}`, color, k.c]);
    }
    for (const l of lines()) rows.push([l.label, l.color, s.line[l.key](t)]);
    for (const m of markers()) for (const pt of m.pts) if (Math.round(pt.t) === Math.round(t)) rows.push([m.label, m.color, pt.price]);
    const row = (label: string, color: string, value: string) => `<div class="tt-row"><i style="background:${color}"></i>${label}: <b>${value}</b></div>`;
    let body = rows.map(([label, color, v]) => row(label, color, formatPrice(v))).join('');
    for (const r of view.uncertainty ? RANGES.filter((x) => !hidden.has(x.key)) : []) {
      const range = rangeAt(data.bootstrap, r.key, t);
      if (range) body += row(r.label, r.color, `${formatPrice(range[0])}–${formatPrice(range[1])}`);
    }
    return `<div class="tt-title">${formatDate(t)}</div>${body}`;
  };

  // Candles under the lines and markers: a wick from high to low and a filled body from open to close, green when the
  // close is at or above the open and red below it. A candle still trading has a dashed, hollow body.
  const candlePlugin: Plugin<'line'> = {
    id: 'powerLawCandles',
    beforeDatasetsDraw(chart) {
      if (!period) return;
      const { ctx } = chart;
      const x = chart.scales.x!;
      const y = chart.scales.y!;
      const { left, top, right, bottom } = chart.chartArea;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, right - left, bottom - top);
      ctx.clip();
      ctx.lineWidth = 1;
      for (const k of barsIn([x.min, x.max])) {
        const [x0, x1] = [x.getPixelForValue(k.t - 0.5), x.getPixelForValue(k.t + k.days - 0.5)];
        const px = Math.round((x0 + x1) / 2) + 0.5;
        const w = Math.max(1, Math.floor((x1 - x0) * 0.7));
        const [yo, yc, yh, yl] = [k.o, k.c, k.h, k.l].map((v) => y.getPixelForValue(v)) as [number, number, number, number];
        const [bodyTop, bodyBottom] = [Math.min(yo, yc), Math.max(yo, yc)];
        const color = candleColor(k);
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.setLineDash(k.partial ? [2, 2] : []);
        ctx.beginPath();
        ctx.moveTo(px, yh);
        ctx.lineTo(px, bodyTop);
        ctx.moveTo(px, bodyBottom);
        ctx.lineTo(px, yl);
        ctx.stroke();
        const bx = Math.round(px - w / 2) + 0.5;
        const h = Math.max(1, bodyBottom - bodyTop);
        if (k.partial) ctx.strokeRect(bx, bodyTop, w - 1, h);
        else ctx.fillRect(bx - 0.5, bodyTop, w, h);
      }
      ctx.restore();
    },
  };

  // Halvings: a thin dashed vertical line at each, under the price and lines; estimated ones fainter. Lines only, no fill.
  const halvingLines: Plugin<'line'> = {
    id: 'powerLawHalvings',
    beforeDatasetsDraw(chart) {
      const { ctx } = chart;
      const x = chart.scales.x!;
      const { left, top, right, bottom } = chart.chartArea;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, right - left, bottom - top);
      ctx.clip();
      ctx.strokeStyle = theme.muted;
      ctx.lineWidth = 1;
      for (const h of halvingDays()) {
        const px = Math.round(x.getPixelForValue(h.t)) + 0.5;
        ctx.globalAlpha = h.estimated ? 0.4 : 0.7;
        ctx.setLineDash(h.estimated ? [1, 4] : [4, 3]);
        ctx.beginPath();
        ctx.moveTo(px, top);
        ctx.lineTo(px, bottom);
        ctx.stroke();
      }
      ctx.restore();
    },
  };

  // Range whiskers for projections, and small labels on the markers. Lines and text only: no shaded areas.
  const annotations: Plugin<'line'> = {
    id: 'powerLawAnnotations',
    afterDatasetsDraw(chart) {
      const { ctx, scales } = chart;
      const x = scales.x!;
      const y = scales.y!;
      const { left, top, right, bottom } = chart.chartArea;
      const visible = (px: number, py: number) => px >= left && px <= right && py >= top && py <= bottom;
      ctx.save();
      // Zoomed in, whiskers and labels near the edge must not spill over the axes.
      ctx.beginPath();
      ctx.rect(left, top, right - left, bottom - top);
      ctx.clip();
      ctx.lineWidth = 1.5;
      for (const pr of whiskers()) {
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
      // Labels: every marker and whisker is an obstacle; confirmed extremes claim space first, then the provisional
      // one, then projections. A label with no free spot is left out (its marker and tooltip remain).
      ctx.font = LABEL_FONT;
      const narrow = chart.width < MOBILE_BREAKPOINT;
      const obstacles: Box[] = [];
      const requests: LabelRequest[] = [];
      for (const m of markers()) {
        const r = markerRadius(chart.width, m.style === 'triangle') + 1;
        for (const [i, pt] of m.pts.entries()) {
          const px = x.getPixelForValue(pt.t);
          const py = y.getPixelForValue(pt.price);
          obstacles.push({ x: px - r, y: py - r, w: 2 * r, h: 2 * r });
          const text = narrow && pt.short ? pt.short : pt.tag;
          if (!m.labels || !text || !visible(px, py)) continue;
          requests.push({ id: `${m.label} ${i}`, text, anchor: { x: px, y: py }, w: ctx.measureText(text).width, h: LABEL_H, side: m.labels.side, priority: m.labels.priority, ...(pt.align ? { align: pt.align } : {}) });
        }
      }
      for (const pr of whiskers()) {
        const py = y.getPixelForValue(pr.price);
        const [x0, x1] = [x.getPixelForValue(tOf(pr.earliest)), x.getPixelForValue(tOf(pr.latest))];
        obstacles.push({ x: x0 - 1, y: py - 5, w: x1 - x0 + 2, h: 10 });
      }
      placed = placeLabels(requests, { area: { x: left, y: top, w: right - left, h: bottom - top }, obstacles, offset: LABEL_OFFSET });
      ctx.fillStyle = theme.text2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (const l of placed) ctx.fillText(l.text, l.x, l.y + l.h / 2);
      ctx.restore();
    },
  };

  // Tags on the price axis: each shown line at the latest day, and today's price (live, else the last close) in
  // amber with a dotted guide across the plot.
  const today = () => (live ? live.price : all.prices.at(-1)![1]);
  const tags = axisTags({
    tags: () => [
      ...lines().map((l) => ({ id: l.key, value: s.line[l.key](priceT.at(-1)!), text: formatPrice(s.line[l.key](priceT.at(-1)!)), color: l.color })),
      { id: 'today', value: today(), text: formatPrice(today()), color: theme.today },
    ],
    guide: () => ({ value: today(), color: theme.today }),
  });
  const tooltip = dateTooltip({
    container,
    tip,
    crosshairColor: () => theme.muted,
    html: tooltipHtml,
    axisLabels: { date: (x, distance) => formatDate(dayAt(x, distance).t), price: (y) => formatPrice(y) },
  });

  const axis = { type: 'logarithmic' as const, grid: { color: theme.grid }, border: { color: theme.grid } };
  const canvas = document.createElement('canvas');
  // A sideways drag reads the chart instead of panning the page, so the browser never cancels the pointer mid-drag.
  canvas.style.touchAction = 'pan-y';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Bitcoin price with the fitted fair, top and bottom lines on log-log axes');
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
      // A resize changes a candle's width: a finer or coarser period may now fit.
      onResize: () => setTimeout(() => pickPeriod() !== period && refresh()),
      scales: {
        x: {
          ...axis,
          min: X_MIN,
          max: X_MAX,
          afterBuildTicks: (ax) => {
            ax.ticks = ticksFor(ax.min, ax.max, ax.chart.width).map((value) => ({ value }));
          },
          ticks: { color: theme.muted, autoSkip: false, maxRotation: 0, callback: (_v, i, ts) => tickLabels(ts.map((x) => x.value))[i] },
        },
        y: {
          ...axis,
          position: 'right',
          // Room for the price tags, which are wider than most tick labels.
          afterFit: (ax) => {
            ax.width = Math.max(ax.width, 84);
          },
          // The default view keeps Chart.js's powers of ten; zoomed in, round values about every 60 px, so a narrow range still has labels.
          afterBuildTicks: (ax) => {
            if (range) ax.ticks = logTicks(ax.min, ax.max, Math.max(3, Math.min(9, Math.floor(ax.chart.height / 60)))).map((value) => ({ value }));
          },
          ticks: { color: theme.muted, callback: (v) => (range ? formatPrice(Number(v)) : formatPriceTick(Number(v))) },
        },
      },
    },
    plugins: [
      halvingLines,
      candlePlugin,
      annotations,
      tags.plugin,
      tooltip,
      zoomInput({ zoom: (r) => setRange(r), reset: () => setRange(null), boxColor: () => theme.text2 }),
    ],
  });
  // Canvas text does not wait for web fonts: draw again once the face has loaded, so labels are placed with its widths.
  document.fonts.load(LABEL_FONT).then(() => chart.update('none'), () => {});

  /** Points the scales at the current range: the default view leaves the price axis to Chart.js. */
  const applyRange = () => {
    const sx = chart.options.scales!.x as { min?: number; max?: number };
    const sy = chart.options.scales!.y as { min?: number; max?: number };
    [sx.min, sx.max] = xSpan();
    if (range) [sy.min, sy.max] = range.y ?? fitY(range.x);
    else {
      delete sy.min;
      delete sy.max;
    }
  };
  /** Rebuilds the datasets for the current state and redraws. */
  function refresh() {
    const was = period;
    period = pickPeriod();
    chart.data.datasets = datasets();
    applyRange();
    chart.update('none');
    if (was !== period || view.candles) opts.onCandles?.(period);
  }
  /** Shows a range; the whole time axis with a fitted price axis is the default view. */
  function setRange(next: Range | null) {
    const wasZoomed = range !== null;
    range = next && !(isFull(next.x, X_LIMITS) && next.y === null) ? next : null;
    refresh();
    if (wasZoomed !== (range !== null)) opts.onZoom?.(range !== null);
  }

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
      s = scene(all, view);
      refresh();
    },
    /** The visible spans, as drawn. */
    range: (): { x: Span; y: Span } => ({ x: [chart.scales.x!.min, chart.scales.x!.max], y: [chart.scales.y!.min, chart.scales.y!.max] }),
    /** Zooms to a range (y null fits the price axis to what is visible); null is the default view. */
    setRange,
    resetZoom: () => setRange(null),
    /**
     * Shows closes fetched after the committed data and the latest live price. The fit, extremes and projections
     * stay as built; zones and breaches follow the closes, as they do for every other day.
     */
    setLive(closes: [number, number][], rate: { t: number; price: number } | null) {
      all = closes.length ? { ...data, prices: [...data.prices, ...closes.filter(([t]) => t > fitEnd)] } : data;
      priceT = all.prices.map((x) => x[0]);
      live = rate && rate.t > priceT.at(-1)! ? rate : null;
      s = scene(all, view);
      refresh();
    },
    /** Bitstamp's daily candles: the committed file plus any fetched live. Drawn while switched on and wide enough. */
    setCandles(rows: ChartCandle[]) {
      daily = new Map(rows.map((k) => [k.t, k]));
      candleEnd = Math.max(-Infinity, ...daily.keys());
      bars = Object.fromEntries(
        PERIODS.map((p) => {
          const list = aggregate([...daily.values()], p);
          const byDay = new Map<number, Bar>();
          for (const k of list) for (let d = 0; d < k.days; d++) byDay.set(k.t + d, k);
          return [p, { list, byDay }];
        }),
      ) as typeof bars;
      refresh();
    },
    /** Hides the legend groups named, and shows every other. */
    setHidden(groups: Iterable<ChartGroup>) {
      hidden = new Set(groups);
      refresh();
    },
    /** Whether candles are drawn now. */
    candlesShown: () => period !== null,
    /** The period of the candles drawn now, or null. */
    candlePeriod: () => period,
    zoomed: () => range !== null,
    /** The halving days drawn as vertical lines, for checks. */
    halvings: () => halvingDays().map((h) => h.t),
    /** The axis price tags drawn last, for checks. */
    tags: tags.placed,
    /** The crosshair's axis labels now, or null, for checks. */
    crosshair: () => tooltip.crosshair(),
    /** The marker labels drawn last, in canvas pixels, for checks. */
    labels: () => placed,
    /** The colour the close on day t is drawn in, for checks. */
    colourOn: (t: number) => ZONE_COLOR[s.zones[priceT.indexOf(t)]!],
  };
}
export type PowerLawChart = ReturnType<typeof createPowerLawChart>;
