import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { BtcHalvings, BtcUsdDaily } from '../../../lib/data/types.ts';
import { dateOf, parseUtcDate, tOf } from '../../../lib/time.ts';
import prototype from '../config/prototype.json' with { type: 'json' };
import { bands } from '../model/bands.ts';
import type { Params } from '../model/types.ts';
import { breaches, priceZones, ZONES_FROM } from '../model/zones.ts';

const params = prototype.params as Params;
const read = <T,>(rel: string) => JSON.parse(readFileSync(new URL(`../../../../data/${rel}`, import.meta.url), 'utf8')) as T;
const rows = read<BtcUsdDaily>('prices/btc-usd.json').rows;
const prices = rows.map(([d, close]) => [tOf(parseUtcDate(d)), close] as const);
const halvings = read<BtcHalvings>('chain/halvings.json').past.map((h) => tOf(parseUtcDate(h.date)));
const zones = priceZones(prices, params);
const zoneOn = (d: string) => zones[rows.findIndex((r) => r[0] === d)];

test('each close is judged against the lines at its own date, with no tolerance', () => {
  const line = bands(params);
  const t = 5000;
  expect(priceZones([[t, line.top(t) * 1.000001]], params)).toEqual(['above']);
  expect(priceZones([[t, line.top(t)]], params)).toEqual(['between']);
  expect(priceZones([[t, line.bottom(t) * 0.999999]], params)).toEqual(['below']);
  expect(priceZones([[ZONES_FROM - 1, 1e9]], params)).toEqual(['early']);
});

test('on the real data: 2017-12-16 above, before 2013 early, the 2018 bottom not above', () => {
  expect(zoneOn('2017-12-16')).toBe('above');
  expect(zoneOn('2012-12-31')).toBe('early');
  expect(zoneOn('2011-06-08')).toBe('early');
  expect(['between', 'below']).toContain(zoneOn('2018-12-15'));
});

test('one breach per halving cycle, at the first close above the top line', () => {
  const idx = breaches(prices, zones, halvings);
  const dates = idx.map((i) => dateOf(prices[i]![0]));
  const cycleOf = (t: number) => halvings.filter((h) => h <= t).length;
  expect(new Set(idx.map((i) => cycleOf(prices[i]![0]))).size).toBe(idx.length);
  for (const i of idx) {
    expect(zones[i]).toBe('above');
    const c = cycleOf(prices[i]![0]);
    expect(prices.slice(0, i).some(([t], j) => zones[j] === 'above' && cycleOf(t) === c)).toBe(false);
  }
  expect(dates.length).toBeGreaterThanOrEqual(3);
});
