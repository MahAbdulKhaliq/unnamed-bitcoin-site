import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { BtcHalvings, BtcUsdDaily, PriceRow } from '../../../lib/data/types.ts';
import { addDays, parseUtcDate, type UtcDate } from '../../../lib/time.ts';
import config from '../config/extremes.json' with { type: 'json' };
import { detectExtremes, type ExtremesConfig } from '../model/extremes.ts';

const readData = <T>(rel: string) => JSON.parse(readFileSync(new URL(`../../../../data/${rel}`, import.meta.url), 'utf8')) as T;
const prices = readData<BtcUsdDaily>('prices/btc-usd.json').rows;
const halvings = readData<BtcHalvings>('chain/halvings.json').past.map((h) => parseUtcDate(h.date));
const cfg = config as ExtremesConfig;
const d = parseUtcDate;
const close = (date: string) => prices.find((r) => r[0] === date)![1];

describe('detectExtremes on the committed data as of 2026-12-05', () => {
  const found = detectExtremes(prices, halvings, cfg, d('2026-12-05'));
  const of = (kind: string, status?: string) => found.filter((e) => e.kind === kind && (status ? e.status === status : e.status !== 'excluded'));

  test("finds the spec's 5 tops at their Coin Metrics closes", () => {
    expect(of('top').map((e) => [e.date, e.price, e.status, e.basis])).toEqual(
      ['2013-12-04', '2017-12-16', '2021-04-13', '2021-11-08', '2025-10-06'].map((date) => [date, close(date), 'confirmed', 'close']),
    );
    expect(of('top').find((e) => e.date === '2021-04-13')!.source).toBe('override');
  });

  test("finds the spec's 3 confirmed bottoms and a provisional low on 2026-12-05, all at their closes", () => {
    expect(of('bottom').map((e) => [e.date, e.price, e.status, e.basis])).toEqual([
      ...['2015-01-14', '2018-12-15', '2022-11-09'].map((date) => [date, close(date), 'confirmed', 'close']),
      ['2026-12-05', close('2026-12-05'), 'provisional', 'close'],
    ]);
  });

  test('marks the 2011 cycle and the March 2020 crash as excluded', () => {
    expect(found.filter((e) => e.status === 'excluded').map((e) => [e.kind, e.date, e.price])).toEqual([
      ['top', '2011-06-08', close('2011-06-08')],
      ['bottom', '2011-11-18', close('2011-11-18')],
      ['bottom', '2020-03-12', close('2020-03-12')],
    ]);
  });

  test('returns extremes in date order', () => {
    const dates = found.map((e) => e.date);
    expect(dates).toEqual([...dates].sort());
  });
});

describe('detectExtremes window rules (synthetic prices)', () => {
  const H = d('2020-01-01');
  /** A flat $100 series with chosen closes and lows. */
  function series(to: UtcDate, closes: Record<string, number> = {}, lows: Record<string, number> = {}): PriceRow[] {
    const rows: PriceRow[] = [];
    for (let day = d('2019-06-01'); day <= to; day = addDays(day, 1)) rows.push([day, closes[day] ?? 100, lows[day] ?? 95, 'cm']);
    return rows;
  }
  const none: ExtremesConfig = { windows: cfg.windows, overrides: [], exclusions: [] };
  const top = (n: number) => addDays(H, n);

  test('nothing before the top window opens', () => {
    expect(detectExtremes(series(top(299)), [H], none, top(299))).toEqual([]);
  });

  test('a top is provisional while its window is open and confirmed once it closes', () => {
    const rows = series(top(1200), { [top(400)]: 500 });
    expect(detectExtremes(rows, [H], none, top(450))[0]).toMatchObject({ kind: 'top', date: top(400), price: 500, status: 'provisional' });
    expect(detectExtremes(rows, [H], none, top(600))[0]).toMatchObject({ kind: 'top', date: top(400), status: 'confirmed' });
  });

  test('an open bottom window uses the lowest close so far, ignoring intraday lows; a closed one the lowest close', () => {
    const rows = series(top(1200), { [top(800)]: 40, [top(900)]: 45 }, { [top(900)]: 30 });
    const open = detectExtremes(rows, [H], none, top(950)).find((e) => e.kind === 'bottom');
    expect(open).toMatchObject({ date: top(800), price: 40, status: 'provisional', basis: 'close' });
    const closed = detectExtremes(rows, [H], none, top(1050)).find((e) => e.kind === 'bottom');
    expect(closed).toMatchObject({ date: top(800), price: 40, status: 'confirmed', basis: 'close' });
  });

  test('ignores every price after asOf', () => {
    const asOf = top(450);
    const later = series(top(1200), { [top(400)]: 500, [top(500)]: 900 });
    expect(detectExtremes(later, [H], none, asOf)).toEqual(detectExtremes(later.filter((r) => r[0] <= asOf), [H], none, asOf));
    expect(detectExtremes(later, [H], none, asOf)[0]!.price).toBe(500);
  });

  test('an exclusion inside a window marks the detected extreme excluded instead of adding a second one', () => {
    const rows = series(top(1200), { [top(400)]: 500 });
    const cfgEx: ExtremesConfig = { ...none, exclusions: [{ kind: 'top', date: top(400), reason: 'test' }] };
    expect(detectExtremes(rows, [H], cfgEx, top(650))).toEqual([
      { kind: 'top', date: top(400), price: 500, basis: 'close', status: 'excluded', source: 'detected' },
    ]);
  });

  test("a window includes its first and last day", () => {
    const rows = series(top(1200), { [top(300)]: 400, [top(1050)]: 10 }, { [top(1050)]: 9 });
    expect(detectExtremes(rows, [H], none, top(1100))).toMatchObject([
      { kind: 'top', date: top(300), price: 400 },
      { kind: 'bottom', date: top(1050), price: 10, status: 'confirmed' },
    ]);
  });

  test('an override inside an open window is provisional, like a detected extreme there', () => {
    const rows = series(top(1200), { [top(400)]: 500, [top(350)]: 450 });
    const cfgOv: ExtremesConfig = { ...none, overrides: [{ kind: 'top', date: top(350), reason: 'test' }] };
    expect(detectExtremes(rows, [H], cfgOv, top(450)).find((e) => e.source === 'override')).toMatchObject({ date: top(350), status: 'provisional' });
    expect(detectExtremes(rows, [H], cfgOv, top(650)).find((e) => e.source === 'override')).toMatchObject({ date: top(350), status: 'confirmed' });
  });

  test('an override on a day detection already found is not added twice', () => {
    const rows = series(top(1200), { [top(400)]: 500 });
    const cfgOv: ExtremesConfig = { ...none, overrides: [{ kind: 'top', date: top(400), reason: 'test' }] };
    expect(detectExtremes(rows, [H], cfgOv, top(650))).toEqual([
      { kind: 'top', date: top(400), price: 500, basis: 'close', status: 'confirmed', source: 'override' },
    ]);
  });

  test('an override on the provisional low keeps its close', () => {
    const rows = series(top(1200), { [top(800)]: 50 });
    const cfgOv: ExtremesConfig = { ...none, overrides: [{ kind: 'bottom', date: top(800), reason: 'test' }] };
    expect(detectExtremes(rows, [H], cfgOv, top(900)).filter((e) => e.kind === 'bottom')).toEqual([
      { kind: 'bottom', date: top(800), price: 50, basis: 'close', status: 'provisional', source: 'override' },
    ]);
  });

  test('an override or exclusion dated after asOf is not shown yet', () => {
    const rows = series(top(1200));
    const cfgLate: ExtremesConfig = { ...none, overrides: [{ kind: 'top', date: top(500), reason: 'test' }] };
    expect(detectExtremes(rows, [H], cfgLate, top(310)).some((e) => e.source === 'override')).toBe(false);
  });
});
