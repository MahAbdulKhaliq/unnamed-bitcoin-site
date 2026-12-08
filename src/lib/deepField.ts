// The deep field behind a page's hero: faint decade lines of a log price axis ($0.01 to $10M), the halvings as
// hairlines (the next one dashed), and specks at three depths, each layer drifting toward the pointer by its depth.
// On the home page the field is also the chart: the top, fair and bottom lines and the price are drawn on the same
// axes, draw themselves in once, and today's amber dot lands at the price's end. It animates only while on screen,
// in a visible tab, with motion on; otherwise it holds one still, fully drawn frame.
import { canvasFont, colors, readTheme, type Palette, type Theme } from './chart/theme.ts';
import { seededRng } from './stats/rng.ts';
import { motionOn, onSettings } from './settings.ts';

/** The field's axes: mid-2009 to 2030 across (today near 85%, the next halving in view), log10 price −2 to 7 down. */
const X0 = Date.UTC(2009, 6, 1);
const X1 = Date.UTC(2030, 0, 1);
const P_LO = -2;
const P_HI = 7;
const DECADES = ['$0.01', '$0.1', '$1', '$10', '$100', '$1k', '$10k', '$100k', '$1M', '$10M'];
/** How far (px) a layer at depth 1 drifts with the pointer. */
const REACH = 18;
/** The depth the price scale and the chart share, so a line stays on its decade while the field drifts. */
const SCALE_DEPTH = 0.45;

/** A chart for the field: [ms, price] points per line, drawn in this order, and today's close. */
export interface FieldChart {
  series: { key: 'top' | 'fair' | 'bottom' | 'price'; points: [number, number][] }[];
  /** The lines carried on past today (the fitted envelope, not a forecast), drawn dotted. */
  projections?: { key: 'top' | 'fair' | 'bottom'; points: [number, number][] }[];
  today: [number, number];
}

export interface FieldOptions {
  halvings: { at: number; estimated: boolean }[];
  chart?: FieldChart;
  /** Where the chart's price axis runs, when it is an element of its own (a stacked phone hero); else the whole field. */
  plotBand?: Element | null;
  /** Half the pointer reach and drift, for a page where the field is only a backdrop. */
  calm?: boolean;
}

export interface FieldHandle {
  /** Frames drawn so far, and whether the loop is running (for checks). */
  frames: () => number;
  running: () => boolean;
  /** How far the chart's entrance has got, 0 to 1 (1 with no chart or with motion off). */
  drawn: () => number;
  /** Today's dot in canvas CSS pixels, or null with no chart. */
  todayAt: () => [number, number] | null;
}

interface Speck { x: number; y: number; r: number; a: number; phase: number; speed: number }
interface Layer { depth: number; specks: Speck[] }

/** The entrance: when each line starts and how long it draws (ms), then the dot's landing and its one pulse. */
const DRAW: Record<FieldChart['series'][number]['key'], [delay: number, duration: number]> = {
  top: [150, 1100],
  fair: [270, 1100],
  bottom: [390, 1100],
  price: [450, 1750],
};
const LAND: [number, number] = [2100, 700];
const PULSE: [number, number] = [2300, 1200];
const ENTRANCE = PULSE[0] + PULSE[1];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** Lands a little past full size and settles, like the page's --ease-spring. */
const easeBack = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;

export function mountDeepField(canvas: HTMLCanvasElement, { halvings, chart, plotBand, calm }: FieldOptions): FieldHandle | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rng = seededRng(0x8acb89fe);
  const layer = (depth: number, n: number, r: [number, number], a: [number, number]): Layer => ({
    depth,
    specks: Array.from({ length: n }, () => ({
      x: rng() * 1.1 - 0.05,
      y: rng() * 1.1 - 0.05,
      r: r[0] + rng() * (r[1] - r[0]),
      a: a[0] + rng() * (a[1] - a[0]),
      phase: rng() * Math.PI * 2,
      speed: 0.4 + rng() * 0.9,
    })),
  });
  const far = layer(0.25, 90, [0.5, 0.9], [0.18, 0.45]);
  const mid = layer(0.55, 46, [0.7, 1.2], [0.2, 0.5]);
  const near = layer(0.95, 18, [1, 1.6], [0.25, 0.6]);
  const reach = calm ? REACH / 2 : REACH;

  let theme: Theme = readTheme();
  let palette: Palette = colors();
  let [w, h, dpr] = [0, 0, 1];
  let frames = 0;
  let raf = 0;
  let onScreen = true;
  /** When the chart's entrance began, or null once it is over (or never ran). */
  let entranceFrom: number | null = chart && motionOn() ? performance.now() : null;
  let progress = entranceFrom === null ? 1 : 0;
  let today: [number, number] | null = null;
  const pointer = { tx: 0, ty: 0, x: 0, y: 0 };

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    [w, h] = [r.width, r.height];
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    draw(performance.now());
  };

  const xOf = (ms: number) => ((ms - X0) / (X1 - X0)) * w;
  /** The band the price axis spans: the plot element's rows when it shows, else the field less room for labels. */
  const band = (): [top: number, bottom: number] => {
    const el = plotBand?.getBoundingClientRect();
    if (el && el.height > 0) {
      const top = canvas.getBoundingClientRect().top;
      return [el.top - top, el.bottom - top];
    }
    return chart ? [56, h - 24] : [0, h];
  };
  let [bandTop, bandBottom] = [0, 0];
  const yOf = (log10: number) => bandTop + (1 - (log10 - P_LO) / (P_HI - P_LO)) * (bandBottom - bandTop);

  function specks(l: Layer, ox: number, oy: number, time: number) {
    ctx!.fillStyle = theme.text;
    for (const s of l.specks) {
      const twinkle = 0.65 + 0.35 * Math.sin(time * 0.001 * s.speed + s.phase);
      ctx!.globalAlpha = s.a * twinkle;
      ctx!.beginPath();
      ctx!.arc(s.x * w + ox, s.y * h + oy, s.r, 0, Math.PI * 2);
      ctx!.fill();
    }
  }

  /** One line of the chart, drawn up to the fraction `f` of its time span. */
  function line(points: [number, number][], f: number, dx: number, dy: number) {
    if (f <= 0 || points.length < 2) return;
    const c = ctx!;
    const t0 = points[0]![0];
    const end = t0 + f * (points.at(-1)![0] - t0);
    c.beginPath();
    let prev: [number, number] | null = null;
    for (const p of points) {
      const [t, v] = p[0] <= end || !prev ? p : [end, prev[1] * (p[1] / prev[1]) ** ((end - prev[0]) / (p[0] - prev[0]))];
      const [x, y] = [xOf(t) + dx, yOf(Math.log10(v)) + dy];
      if (prev) c.lineTo(x, y);
      else c.moveTo(x, y);
      if (p[0] > end) break;
      prev = p;
    }
    c.stroke();
  }

  function draw(time: number) {
    frames++;
    const c = ctx!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    [bandTop, bandBottom] = band();
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    const moving = raf !== 0;
    const drift = calm ? 0.5 : 1;
    const shift = (depth: number) => {
      const d = moving ? [Math.sin(time / 9000 + depth * 3) * 6 * drift, Math.cos(time / 11000 + depth * 2) * 4 * drift] : [0, 0];
      return [pointer.x * reach * depth + d[0]! * depth, pointer.y * reach * depth + d[1]! * depth] as const;
    };
    const narrow = w < 720;
    // On a phone the text covers the field: a backdrop-only field drops its labels, and a chart's halving labels move
    // down to the top of its plot band, under the text.
    const labels = !(calm && narrow);
    const stacked = bandTop > 56;

    specks(far, ...shift(far.depth), time);

    // Decade lines of the log price axis, labelled at the right edge.
    const [dx, dy] = shift(SCALE_DEPTH);
    c.globalAlpha = 1;
    c.strokeStyle = theme.grid;
    c.lineWidth = 1;
    c.font = canvasFont(11, 500);
    c.textBaseline = 'bottom';
    c.textAlign = 'right';
    for (let p = P_LO; p <= P_HI; p++) {
      const y = Math.round(yOf(p) + dy) + 0.5;
      c.beginPath();
      c.moveTo(-reach, y);
      c.lineTo(w + reach, y);
      c.stroke();
      if (labels) {
        c.globalAlpha = 0.5;
        c.fillStyle = theme.muted;
        c.fillText(DECADES[p - P_LO]!, w - 12 + dx, y - 4);
        c.globalAlpha = 1;
      }
    }

    specks(mid, ...shift(mid.depth), time);

    // The halvings: hairlines, the estimated one dashed, each named by its year at the top.
    const [hx, hy] = shift(0.75);
    c.strokeStyle = theme.muted;
    c.fillStyle = theme.muted;
    c.textBaseline = 'top';
    c.textAlign = 'left';
    // Narrow fields name only the year, and a label that would run into the one before it is left out.
    const wide = w >= 900;
    let freeX = -Infinity;
    for (const { at, estimated } of halvings) {
      const x = Math.round(xOf(at) + hx) + 0.5;
      c.globalAlpha = estimated ? 0.4 : 0.32;
      c.setLineDash(estimated ? [3, 5] : []);
      c.beginPath();
      c.moveTo(x, -reach + hy);
      c.lineTo(x, h + reach);
      c.stroke();
      const label = `${new Date(at).getUTCFullYear()}${wide ? (estimated ? ' halving, est.' : ' halving') : estimated ? ' est.' : ''}`;
      if (!labels || x + 6 < freeX || x + 6 + c.measureText(label).width > w) continue;
      c.globalAlpha = 0.6;
      c.fillText(label, x + 6, (stacked ? bandTop - 14 : 14) + hy);
      freeX = x + 6 + c.measureText(label).width + 8;
    }
    c.setLineDash([]);
    c.globalAlpha = 1;

    if (chart) drawChart(time, dx, dy);

    if (!narrow) specks(near, ...shift(near.depth), time);
    c.globalAlpha = 1;
  }

  function drawChart(time: number, dx: number, dy: number) {
    const c = ctx!;
    const elapsed = entranceFrom === null ? Infinity : time - entranceFrom;
    if (elapsed >= ENTRANCE) entranceFrom = null;
    progress = clamp01(elapsed / ENTRANCE);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (const { key, points } of chart!.series) {
      const [delay, duration] = DRAW[key];
      const x = clamp01((elapsed - delay) / duration);
      c.strokeStyle = palette[key];
      c.lineWidth = key === 'price' ? 1.5 : 1.6;
      line(points, key === 'price' ? easeInOut(x) : easeOut(x), dx, dy);
    }
    // The projections continue each line from today once that line has drawn in: dotted and fainter.
    c.setLineDash([2, 4]);
    c.globalAlpha = 0.7;
    for (const { key, points } of chart!.projections ?? []) {
      const [delay, duration] = DRAW[key];
      c.strokeStyle = palette[key];
      c.lineWidth = 1.4;
      line(points, easeOut(clamp01((elapsed - delay - duration) / 700)), dx, dy);
    }
    c.setLineDash([]);
    c.globalAlpha = 1;
    const [t, close] = chart!.today;
    today = [xOf(t) + dx, yOf(Math.log10(close)) + dy];
    const pulse = clamp01((elapsed - PULSE[0]) / PULSE[1]);
    if (pulse > 0 && pulse < 1) {
      c.globalAlpha = 0.9 * (1 - easeOut(pulse));
      c.strokeStyle = theme.today;
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(today[0], today[1], 4 * (1 + 4.5 * easeOut(pulse)), 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
    }
    const land = clamp01((elapsed - LAND[0]) / LAND[1]);
    if (land > 0) {
      const r = 4.5 * easeBack(land);
      c.globalAlpha = Math.min(1, land * 3);
      c.fillStyle = theme.today;
      c.strokeStyle = theme.plot;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(today[0], today[1], r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.globalAlpha = 1;
    }
  }

  const loop = (time: number) => {
    draw(time);
    raf = requestAnimationFrame(loop);
  };
  const sync = () => {
    const want = onScreen && !document.hidden && motionOn();
    canvas.dataset.running = String(want);
    if (want && !raf) raf = requestAnimationFrame(loop);
    if (!want && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      pointer.x = pointer.tx;
      pointer.y = pointer.ty;
      draw(performance.now());
    }
  };

  addEventListener(
    'pointermove',
    (e) => {
      if (!raf) return;
      pointer.tx = (e.clientX / innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / innerHeight) * 2 - 1;
    },
    { passive: true },
  );
  new IntersectionObserver(([e]) => {
    onScreen = !!e?.isIntersecting;
    sync();
  }).observe(canvas);
  new ResizeObserver(resize).observe(canvas);
  if (plotBand) new ResizeObserver(() => draw(performance.now())).observe(plotBand);
  document.addEventListener('visibilitychange', sync);
  onSettings(() => {
    theme = readTheme();
    palette = colors();
    if (!motionOn()) {
      pointer.tx = pointer.ty = 0;
      entranceFrom = null;
    }
    sync();
    if (!raf) draw(performance.now());
  });
  resize();
  sync();
  return { frames: () => frames, running: () => raf !== 0, drawn: () => progress, todayAt: () => today };
}
