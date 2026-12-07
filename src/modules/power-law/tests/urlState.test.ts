import { expect, test } from 'vitest';
import type { ViewParams } from '../model/types.ts';
import { decodeView, encodeView, sameView, type ViewState } from '../ui/urlState.ts';

const params: ViewParams = { nFair: 4.50134422969203, AFair: 7.174459311325224e-13, topP: 0.6564177390911788, topC: 137.4129258462951, botP: 0.4720332372096204, botC: 61.46273552497792, topS: 0, botS: 0 };
const latest: ViewState = { params, anchor: 'latest', projection: 'measured', uncertainty: false, candles: false, candleSize: 'auto' };

test('the default view has an empty query', () => {
  expect(encodeView(latest, latest)).toBe('');
  expect(decodeView('', latest)).toEqual(latest);
});

test('a changed view round-trips exactly, to the last bit of every param', () => {
  const v: ViewState = { params: { ...params, topC: 0.1 + 0.2, AFair: 1.2345678901234567e-13 }, anchor: { blend: 0.5 }, projection: 'prototype', uncertainty: true, candles: true, candleSize: 'week' };
  const q = encodeView(v, latest);
  expect(q).toContain('topC=0.30000000000000004');
  expect(q).toContain('c=1');
  expect(q).toContain('cs=week');
  const back = decodeView(q, latest);
  expect(back).toEqual(v);
  expect(sameView(back, v)).toBe(true);
});

test('each offered anchor round-trips, and no other anchor is read from a link', () => {
  expect(decodeView('anchor=blend:0.25', latest).anchor).toBe('latest');
  for (const anchor of ['latest', 'ls', { blend: 0.5 }] as const) {
    expect(decodeView(encodeView({ ...latest, anchor }, latest), latest).anchor).toEqual(anchor);
  }
});

test('bad or missing values fall back to the latest fit, one field at a time', () => {
  const v = decodeView('nFair=abc&topC=-5&anchor=blend:7&projection=nope&u=2&c=yes&cs=hour&botP=Infinity', latest);
  expect(v.params.nFair).toBe(params.nFair);
  expect(v.params.topC).toBe(-5); // a crossing value is allowed through: the page warns, it never clamps
  expect(v.params.botP).toBe(params.botP);
  expect(v.anchor).toBe('latest');
  expect(v.projection).toBe('measured');
  expect(v.uncertainty).toBe(false);
  expect(v.candles).toBe(false);
  expect(v.candleSize).toBe('auto');
});

test('each candle size round-trips', () => {
  for (const candleSize of ['auto', 'day', 'week', 'month'] as const) expect(decodeView(encodeView({ ...latest, candleSize }, latest), latest).candleSize).toBe(candleSize);
});

test('sameView compares every field', () => {
  expect(sameView(latest, { ...latest })).toBe(true);
  expect(sameView(latest, { ...latest, uncertainty: true })).toBe(false);
  expect(sameView(latest, { ...latest, candles: true })).toBe(false);
  expect(sameView(latest, { ...latest, candleSize: 'month' })).toBe(false);
  expect(sameView(latest, { ...latest, anchor: 'ls' })).toBe(false);
  expect(sameView(latest, { ...latest, params: { ...params, botC: params.botC * (1 + 1e-15) } })).toBe(false);
});

test('a link from before the gap slopes keeps its view, and the slopes round-trip', () => {
  // Written before topS and botS existed: the six params, no slopes.
  const old = 'nFair=5&AFair=1e-17&topP=0.5&topC=40&botP=0.4&botC=20';
  expect(decodeView(old, latest).params).toEqual({ nFair: 5, AFair: 1e-17, topP: 0.5, topC: 40, botP: 0.4, botC: 20, topS: 0, botS: 0 });
  const v: ViewState = { ...latest, params: { ...params, topP: 0, topC: 8.397527834149285, topS: -0.816 } };
  const q = encodeView(v, latest);
  expect(q).toContain('topS=-0.816');
  expect(q).toContain('botS=0');
  expect(decodeView(q, latest)).toEqual(v);
});
