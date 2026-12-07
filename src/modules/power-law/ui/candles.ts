import { dateOf, parseUtcDate, tOf } from '../../../lib/time.ts';

/** One Bitstamp day at t; `partial` while the day is still trading. */
export interface ChartCandle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  partial: boolean;
}

/** How much time one drawn candle covers. Zoomed out, days merge into weeks (Monday to Sunday, UTC) and months. */
export type CandlePeriod = 'day' | 'week' | 'month';
export const PERIODS: readonly CandlePeriod[] = ['day', 'week', 'month'];

/** A drawn candle: its first day t, the days its slot covers, and `partial` while that slot is not over. */
export interface Bar extends ChartCandle {
  days: number;
}

const monthStart = (t: number) => tOf(parseUtcDate(`${dateOf(t).slice(0, 7)}-01`));
/** The first day and length of the slot that holds day t. Day 0 (2009-01-03) was a Saturday, so Monday is t ≡ 2 (mod 7). */
export function slotOf(t: number, period: CandlePeriod): [start: number, days: number] {
  if (period === 'day') return [t, 1];
  if (period === 'week') return [t - ((((t - 2) % 7) + 7) % 7), 7];
  const start = monthStart(t);
  return [start, monthStart(start + 31) - start];
}

/**
 * Daily candles merged into slots of a period: the first day's open, the highest high, the lowest low and the last
 * day's close. A slot is partial while one of its days is still trading or its last day is past the newest candle.
 */
export function aggregate(daily: readonly ChartCandle[], period: CandlePeriod): Bar[] {
  const sorted = [...daily].sort((a, b) => a.t - b.t);
  const lastDay = sorted.at(-1)?.t ?? -Infinity;
  const bars: Bar[] = [];
  for (const k of sorted) {
    const [start, days] = slotOf(k.t, period);
    const bar = bars.at(-1);
    if (bar && bar.t === start) {
      bar.h = Math.max(bar.h, k.h);
      bar.l = Math.min(bar.l, k.l);
      bar.c = k.c;
      bar.partial ||= k.partial;
    } else bars.push({ ...k, t: start, days });
  }
  for (const b of bars) b.partial ||= b.t + b.days - 1 > lastDay;
  return bars;
}

/** A candle closed at or above its open. */
export const isUp = (k: Pick<ChartCandle, 'o' | 'c'>) => k.c >= k.o;
