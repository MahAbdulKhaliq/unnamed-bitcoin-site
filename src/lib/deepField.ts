// The home page's deep field: a canvas behind the hero holding the almanac the chart is cut from. Faint decade lines
// of a log price axis ($0.01 to $10M), the halvings as hairlines (the next one dashed), and specks at three depths.
// Each layer drifts toward the pointer by its depth, so the field reads as depth behind the chart. No hue: every ink
// comes from the page's neutral tokens. It animates only while on screen, in a visible tab, with motion on; otherwise
// it holds one still frame.
import { canvasFont, readTheme, type Theme } from './chart/theme.ts';
import { seededRng } from './stats/rng.ts';
import { motionOn, onSettings } from './settings.ts';

/** The field's axes: years 2009 to 2033 across, log10 price −2 ($0.01) to 7 ($10M) down. */
const X0 = Date.UTC(2009, 0, 1);
const X1 = Date.UTC(2033, 0, 1);
const P_LO = -2;
const P_HI = 7;
const DECADES = ['$0.01', '$0.1', '$1', '$10', '$100', '$1k', '$10k', '$100k', '$1M', '$10M'];
/** How far (px) a layer at depth 1 drifts with the pointer. */
const REACH = 18;

interface Speck { x: number; y: number; r: number; a: number; phase: number; speed: number }
interface Layer { depth: number; specks: Speck[] }

export interface FieldHandle {
  /** Frames drawn so far, and whether the loop is running (for checks). */
  frames: () => number;
  running: () => boolean;
}

/**
 * `scaleBeside`, if given, is the element the decade labels sit just left of (the hero's chart), like an outer scale;
 * when it is near the left edge (a stacked phone layout) the labels go to the field's right edge instead.
 */
export function mountDeepField(canvas: HTMLCanvasElement, halvings: { at: number; estimated: boolean }[], scaleBeside?: Element): FieldHandle | null {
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

  let theme: Theme = readTheme();
  let [w, h, dpr] = [0, 0, 1];
  let frames = 0;
  let raf = 0;
  let onScreen = true;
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
  const yOf = (p: number) => (1 - (p - P_LO) / (P_HI - P_LO)) * h;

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

  function draw(time: number) {
    frames++;
    const c = ctx!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    const moving = raf !== 0;
    const shift = (depth: number) => {
      const drift = moving ? [Math.sin(time / 9000 + depth * 3) * 6, Math.cos(time / 11000 + depth * 2) * 4] : [0, 0];
      return [pointer.x * REACH * depth + drift[0]! * depth, pointer.y * REACH * depth + drift[1]! * depth] as const;
    };

    specks(far, ...shift(far.depth), time);

    // Decade lines of the log price axis, labelled at the left edge.
    const [dx, dy] = shift(0.45);
    c.globalAlpha = 1;
    c.strokeStyle = theme.grid;
    c.lineWidth = 1;
    c.font = canvasFont(11, 500);
    c.textBaseline = 'bottom';
    const beside = scaleBeside ? scaleBeside.getBoundingClientRect().left - canvas.getBoundingClientRect().left : 0;
    const [labelX, align] = beside > 240 ? [beside - 12, 'right' as const] : [w - 12, 'right' as const];
    c.textAlign = align;
    for (let p = P_LO; p <= P_HI; p++) {
      const y = Math.round(yOf(p) + dy) + 0.5;
      c.beginPath();
      c.moveTo(-REACH, y);
      c.lineTo(w + REACH, y);
      c.stroke();
      c.globalAlpha = 0.5;
      c.fillStyle = theme.muted;
      c.fillText(DECADES[p - P_LO]!, labelX + dx, y - 4);
      c.globalAlpha = 1;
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
      c.moveTo(x, -REACH + hy);
      c.lineTo(x, h + REACH);
      c.stroke();
      const label = `${new Date(at).getUTCFullYear()}${wide ? (estimated ? ' halving, est.' : ' halving') : estimated ? ' est.' : ''}`;
      if (x + 6 < freeX) continue;
      c.globalAlpha = 0.6;
      c.fillText(label, x + 6, 14 + hy);
      freeX = x + 6 + c.measureText(label).width + 8;
    }
    c.setLineDash([]);

    specks(near, ...shift(near.depth), time);
    c.globalAlpha = 1;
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
  document.addEventListener('visibilitychange', sync);
  onSettings(() => {
    theme = readTheme();
    if (!motionOn()) {
      pointer.tx = pointer.ty = 0;
    }
    sync();
    if (!raf) draw(performance.now());
  });
  resize();
  sync();
  return { frames: () => frames, running: () => raf !== 0 };
}
