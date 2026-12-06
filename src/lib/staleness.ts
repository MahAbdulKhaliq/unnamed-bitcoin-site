import { tOf, utcToday, type UtcDate } from './time.ts';

/** Data older than this many days (last close to today, UTC) gets a notice: the daily update has missed several runs. */
export const MAX_DATA_AGE_DAYS = 3;

/** Whole days from the last close's date to today in UTC. A normal day, after the 01:17 UTC run, gives 1. */
export const dataAgeDays = (lastClose: UtcDate, now: Date): number => tOf(utcToday(now)) - tOf(lastClose);

export const isStale = (lastClose: UtcDate, now: Date): boolean => dataAgeDays(lastClose, now) > MAX_DATA_AGE_DAYS;
