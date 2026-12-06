import { parseUtcDate, tOf } from '../time.ts';

const jan1 = (y: number) => tOf(parseUtcDate(`${y}-01-01`));

/** The x range of the log–log time axis: 2010 to the end of 2050. */
export const X_MIN = jan1(2010);
export const X_MAX = jan1(2051);

/** Plots narrower than this get the short tick list. */
export const MOBILE_BREAKPOINT = 600;

const WIDE = [2011, 2012, 2013, 2014, 2015, 2017, 2019, 2021, 2023, 2025, 2028, 2031, 2035, 2040, 2045, 2050].map(jan1);
const NARROW = [2011, 2013, 2016, 2020, 2025, 2035, 2050].map(jan1);

/** Year ticks (as t) spaced to read evenly on a log axis: 16 on a wide plot, 7 on a narrow one. */
export const yearTicks = (plotWidth: number): number[] => (plotWidth < MOBILE_BREAKPOINT ? NARROW : WIDE);
