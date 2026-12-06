import { parseUtcDate, tOf } from '../time.ts';

const jan1 = (y: number) => tOf(parseUtcDate(`${y}-01-01`));

/** The x range of the log–log time axis: 2010 to the end of 2050. */
export const X_MIN = jan1(2010);
export const X_MAX = jan1(2051);

// Tiers go by the chart's width, not the plot's: the plot's width depends on the labels, so a tier chosen by it can flip back.
/** Charts narrower than this get the short tick list: 16 labels need about 960 px to keep clear space. */
export const MOBILE_BREAKPOINT = 960;
/** Charts narrower than this (phones under about 370 px) get the shortest list, so labels keep clear space. */
export const TINY_BREAKPOINT = 350;

const WIDE = [2011, 2012, 2013, 2014, 2015, 2017, 2019, 2021, 2023, 2025, 2028, 2031, 2035, 2040, 2045, 2050].map(jan1);
const NARROW = [2011, 2013, 2016, 2020, 2026, 2035, 2050].map(jan1);
const TINY = [2011, 2014, 2018, 2025, 2040].map(jan1);

/** Year ticks (as t) spaced to read evenly on a log axis: 16 on a wide plot, 7 on a narrow one, 5 on a tiny one. */
export const yearTicks = (chartWidth: number): number[] => (chartWidth < TINY_BREAKPOINT ? TINY : chartWidth < MOBILE_BREAKPOINT ? NARROW : WIDE);
