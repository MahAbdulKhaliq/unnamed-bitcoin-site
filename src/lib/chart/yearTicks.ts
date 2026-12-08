import { dateOf, parseUtcDate, tOf } from '../time.ts';

const jan1 = (y: number) => tOf(parseUtcDate(`${y}-01-01`));

/** The x range of the log–log time axis: 2010 to the end of 2050. */
export const X_MIN = jan1(2010);
export const X_MAX = jan1(2051);

// Tiers go by the chart's width, not the plot's: the plot's width depends on the labels, so a tier chosen by it can flip back.
/** Charts narrower than this get the short tick list: 16 labels need about 960 px to keep 3 px of clear space; 1000 leaves room for fonts that render a little wider (Linux CI measured 2.99 px at 960). */
export const MOBILE_BREAKPOINT = 1000;
/** Charts narrower than this (phones under about 396 px) get the shortest list: at 359 px (a 375 px phone) Linux CI measured 2.42 px between 2026 and 2035. */
export const TINY_BREAKPOINT = 380;

const WIDE = [2011, 2012, 2013, 2014, 2015, 2017, 2019, 2021, 2023, 2025, 2028, 2031, 2035, 2040, 2045, 2050].map(jan1);
const NARROW = [2011, 2013, 2016, 2020, 2026, 2035, 2050].map(jan1);
const TINY = [2011, 2014, 2018, 2025, 2040].map(jan1);

/** Year ticks (as t) spaced to read evenly on a log axis: 16 on a wide plot, 7 on a narrow one, 5 on a tiny one. */
export const yearTicks = (chartWidth: number): number[] => (chartWidth < TINY_BREAKPOINT ? TINY : chartWidth < MOBILE_BREAKPOINT ? NARROW : WIDE);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** What an axis's ticks mark: 1 January each, the 1st of months, or days. */
export type TickLevel = 'year' | 'month' | 'day';
export const levelOf = (ticks: readonly number[]): TickLevel => {
  const dates = ticks.map((t) => dateOf(Math.round(t)));
  return dates.every((d) => d.endsWith('-01-01')) ? 'year' : dates.every((d) => d.endsWith('-01')) ? 'month' : 'day';
};

/**
 * A tick's label, given the tick before it (none for the first) and the axis level. Years read "2024". Months read
 * "Mar", with the year on the first tick and whenever it changes ("Nov 2025 Feb 2026 May"). Days read "5", with the
 * month when it changes ("Dec 3") and the year on the first tick and whenever it changes ("Jan 2, 2027"). So every
 * zoomed axis says which year and month each tick is in.
 */
export function tickLabel(t: number, prev: number | undefined, level: TickLevel): string {
  const d = dateOf(Math.round(t));
  const p = prev === undefined ? '' : dateOf(Math.round(prev));
  const [year, month, day] = [d.slice(0, 4), MONTHS[Number(d.slice(5, 7)) - 1]!, String(Number(d.slice(8)))];
  const newYear = p.slice(0, 4) !== year;
  if (level === 'year') return year;
  if (level === 'month') return newYear ? `${month} ${year}` : month;
  if (newYear) return `${month} ${day}, ${year}`;
  return p.slice(0, 7) === d.slice(0, 7) ? day : `${month} ${day}`;
}

/** Every tick's label, as the chart draws them. */
export const tickLabels = (ticks: readonly number[]): string[] => {
  const level = levelOf(ticks);
  return ticks.map((t, i) => tickLabel(t, ticks[i - 1], level));
};

/** Room the y-axis labels take from the chart's width, and the estimated width of one label character plus the gap. */
const Y_AXIS_PX = 72;
const CHAR_PX = 7;
const GAP_PX = 12;

/** Keeps candidates left to right whose labels fit beside the last one kept and inside the plot, on a log axis. */
function thin(candidates: number[], min: number, max: number, plotWidth: number, level: TickLevel): number[] {
  const px = (t: number) => ((Math.log(t) - Math.log(min)) / (Math.log(max) - Math.log(min))) * plotWidth;
  const kept: number[] = [];
  let edge = -Infinity;
  for (const t of candidates) {
    const half = (tickLabel(t, kept.at(-1), level).length * CHAR_PX) / 2;
    const x = px(t);
    if (x - half < 0 || x + half > plotWidth || x - half < edge + GAP_PX) continue;
    kept.push(t);
    edge = x + half;
  }
  return kept;
}

/**
 * Ticks for the visible range. The full axis keeps the fixed year lists. A zoomed range uses the coarsest of
 * 1 January, the 1st of each month, or every day that still gives at least 3 ticks, thinned so labels never touch.
 */
export function ticksFor(min: number, max: number, chartWidth: number): number[] {
  if (min <= X_MIN && max >= X_MAX) return yearTicks(chartWidth);
  const plotWidth = Math.max(chartWidth - Y_AXIS_PX, 1);
  const [first, last] = [dateOf(Math.ceil(min)), dateOf(Math.floor(max))];
  const inRange = (ts: number[]) => ts.filter((t) => t >= min && t <= max);
  const y0 = Number(first.slice(0, 4));
  const y1 = Number(last.slice(0, 4));
  const years = inRange(Array.from({ length: y1 - y0 + 1 }, (_, i) => jan1(y0 + i)));
  let out = thin(years, min, max, plotWidth, 'year');
  if (out.length >= 3) return out;
  const months: number[] = [];
  for (let y = y0; y <= y1; y++) for (let m = 1; m <= 12; m++) months.push(tOf(parseUtcDate(`${y}-${String(m).padStart(2, '0')}-01`)));
  out = thin(inRange(months), min, max, plotWidth, 'month');
  if (out.length >= 3) return out;
  const days = Array.from({ length: Math.floor(max) - Math.ceil(min) + 1 }, (_, i) => Math.ceil(min) + i);
  return thin(days, min, max, plotWidth, 'day');
}
