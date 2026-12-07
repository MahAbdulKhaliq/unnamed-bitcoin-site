// The viewer's settings. They live in page memory and the URL query only; they never touch data.
import type { Anchor, Params, ViewParams } from '../model/types.ts';
import { PERIODS, type CandlePeriod } from './candles.ts';

/** Where projections come from: the measured halving offsets, or the prototype's fixed +500/+830 days. */
export type ProjectionSource = 'measured' | 'prototype';

export interface ViewState {
  params: ViewParams;
  anchor: Anchor;
  projection: ProjectionSource;
  uncertainty: boolean;
  /** Bitstamp daily candles in place of the close line, where a day is wide enough to draw. */
  candles: boolean;
  /** The candle size: one the reader picked, or 'auto' for the finest that fits the zoom. */
  candleSize: CandleSize;
}

export type CandleSize = 'auto' | CandlePeriod;

/** Every param the form and the URL carry. A link from before the slopes has no topS or botS and keeps the default's. */
export const PARAM_KEYS = ['nFair', 'AFair', 'topP', 'topC', 'botP', 'botC', 'topS', 'botS'] as const satisfies readonly (keyof Params)[];

export const anchorText = (a: Anchor) => (typeof a === 'string' ? a : `blend:${a.blend}`);

/** The anchors the form offers, by their URL text. A link can only name one of these, so the form can always show it. */
export const ANCHORS: Readonly<Record<string, Anchor>> = { latest: 'latest', ls: 'ls', 'blend:0.5': { blend: 0.5 } };

function parseAnchor(s: string | null): Anchor | null {
  return s !== null && Object.hasOwn(ANCHORS, s) ? ANCHORS[s]! : null;
}

const sameAnchor = (a: Anchor, b: Anchor) => anchorText(a) === anchorText(b);

export const sameView = (a: ViewState, b: ViewState): boolean =>
  PARAM_KEYS.every((k) => a.params[k] === b.params[k]) && sameAnchor(a.anchor, b.anchor) && a.projection === b.projection && a.uncertainty === b.uncertainty && a.candles === b.candles && a.candleSize === b.candleSize;

/**
 * The query string for a view, holding only what differs from the default view. Params are written with
 * String(x), the shortest text that parses back to the same double, so a link restores them exactly.
 */
export function encodeView(v: ViewState, defaults: ViewState): string {
  const q = new URLSearchParams();
  if (PARAM_KEYS.some((k) => v.params[k] !== defaults.params[k])) for (const k of PARAM_KEYS) q.set(k, String(v.params[k]));
  if (!sameAnchor(v.anchor, defaults.anchor)) q.set('anchor', anchorText(v.anchor));
  if (v.projection !== defaults.projection) q.set('projection', v.projection);
  if (v.uncertainty !== defaults.uncertainty) q.set('u', v.uncertainty ? '1' : '0');
  if (v.candles !== defaults.candles) q.set('c', v.candles ? '1' : '0');
  if (v.candleSize !== defaults.candleSize) q.set('cs', v.candleSize);
  return q.toString();
}

/** The view a query asks for. A missing or unreadable field keeps its default; a finite param is taken as typed. */
export function decodeView(query: string, defaults: ViewState): ViewState {
  const q = new URLSearchParams(query);
  const num = (k: keyof Params) => {
    const s = q.get(k);
    const x = s === null || s.trim() === '' ? NaN : Number(s);
    return Number.isFinite(x) ? x : defaults.params[k];
  };
  const projection = q.get('projection');
  const size = q.get('cs');
  const flag = (k: string, d: boolean) => (q.get(k) === '1' ? true : q.get(k) === '0' ? false : d);
  return {
    params: Object.fromEntries(PARAM_KEYS.map((k) => [k, num(k)])) as unknown as ViewParams,
    anchor: parseAnchor(q.get('anchor')) ?? defaults.anchor,
    projection: projection === 'measured' || projection === 'prototype' ? projection : defaults.projection,
    uncertainty: flag('u', defaults.uncertainty),
    candles: flag('c', defaults.candles),
    candleSize: size === 'auto' || (PERIODS as readonly string[]).includes(size ?? '') ? (size as CandleSize) : defaults.candleSize,
  };
}
