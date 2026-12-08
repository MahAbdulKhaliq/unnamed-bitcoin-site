/** A small static chart drawn as SVG paths: time on x, log price on y, every series on one shared scale. */
export type Point = readonly [t: number, value: number];

export interface SparkBox { width: number; height: number; pad: { top: number; right: number; bottom: number; left: number } }

export interface Spark {
  /** One SVG path `d` per series, in the order given. */
  paths: string[];
  x: (t: number) => number;
  y: (value: number) => number;
  /** The powers of ten inside the value range, for gridlines. */
  decades: number[];
}

const r = (n: number) => Math.round(n * 10) / 10;

/** Scales the series into the box: the earliest and latest t meet the left and right pads, the lowest and highest value the bottom and top. */
export function sparkline(series: readonly (readonly Point[])[], box: SparkBox): Spark {
  const all = series.flat();
  const ts = all.map(([t]) => t);
  const logs = all.map(([, v]) => Math.log10(v));
  const [t0, t1] = [Math.min(...ts), Math.max(...ts)];
  const [l0, l1] = [Math.min(...logs), Math.max(...logs)];
  const { width, height, pad } = box;
  const x = (t: number) => pad.left + ((t - t0) / (t1 - t0 || 1)) * (width - pad.left - pad.right);
  const y = (v: number) => height - pad.bottom - ((Math.log10(v) - l0) / (l1 - l0 || 1)) * (height - pad.top - pad.bottom);
  const paths = series.map((pts) => pts.map(([t, v], i) => `${i ? 'L' : 'M'}${r(x(t))} ${r(y(v))}`).join(''));
  const decades: number[] = [];
  for (let p = Math.ceil(l0); p <= Math.floor(l1); p++) decades.push(10 ** p);
  return { paths, x, y, decades };
}
