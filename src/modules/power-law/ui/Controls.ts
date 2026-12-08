// The settings form: six params, the anchor, presets and reset, plus the chart's candle settings (form="controls" in the chart panel), kept in the URL.
import { fit } from '../model/fit.ts';
import { checkInvariants } from '../model/invariants.ts';
import type { Extreme } from '../model/types.ts';
import { ANCHORS, anchorText, decodeView, encodeView, PARAM_KEYS, sameView, type CandleSize, type ViewState } from './urlState.ts';

/** The presets, in the order the select lists them. */
export const PRESETS = ['latest', 'prototype', 'traditional'] as const;
export type Presets = Record<(typeof PRESETS)[number], ViewState>;

export interface ControlsOptions {
  form: HTMLFormElement;
  /** Where invariant violations are listed. They are warnings: the typed values are drawn as they are. */
  warnings: HTMLElement;
  presets: Presets;
  extremes: Extreme[];
  /** Called with each view the reader makes; the first view is returned by mountControls instead. */
  onChange: (v: ViewState) => void;
}

/** Wires the form and shows the view in the URL (or the latest preset), which it returns. */
export function mountControls({ form, warnings, presets, extremes, onChange }: ControlsOptions): ViewState {
  const field = <T extends HTMLElement>(name: string) => form.elements.namedItem(name) as T;
  const preset = field<HTMLSelectElement>('preset');
  const anchor = field<HTMLSelectElement>('anchor');
  const candles = field<HTMLInputElement>('candles');
  const candleSize = field<HTMLSelectElement>('candleSize');
  let view = decodeView(location.search, presets.latest);

  /** The display toggles are not part of a preset: picking one keeps them, and they never make a view "custom". */
  const display = (v: ViewState) => ({ candles: v.candles, candleSize: v.candleSize });
  const presetOf = (v: ViewState) => PRESETS.find((k) => sameView(v, { ...presets[k], ...display(v) })) ?? 'custom';

  /** Shows `v` everywhere except the input being typed into, and writes the URL. */
  function render(v: ViewState, typing?: HTMLInputElement) {
    view = v;
    for (const k of PARAM_KEYS) {
      const input = field<HTMLInputElement>(k);
      if (input !== typing) input.value = String(v.params[k]);
    }
    anchor.value = anchorText(v.anchor);
    preset.value = presetOf(v);
    candles.checked = v.candles;
    candleSize.value = v.candleSize;
    candleSize.disabled = !v.candles;
    // Traditional breaks the invariants by design (constant gaps, a top line above recent tops), so it shows none (owner, 2026-12-07).
    const problems = preset.value === 'traditional' ? [] : checkInvariants(v.params, extremes);
    warnings.replaceChildren(...problems.map((p) => Object.assign(document.createElement('li'), { textContent: p.message })));
    warnings.hidden = problems.length === 0;
    const q = encodeView(v, presets.latest);
    history.replaceState(null, '', `${q ? `?${q}` : location.pathname}${location.hash}`);
  }
  /** Shows a view the reader made, and redraws. */
  function show(v: ViewState, typing?: HTMLInputElement) {
    render(v, typing);
    onChange(v);
  }

  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    if (!(PARAM_KEYS as readonly string[]).includes(input.name)) return;
    const x = input.value.trim() === '' ? NaN : Number(input.value);
    if (Number.isFinite(x)) show({ ...view, params: { ...view.params, [input.name]: x } }, input);
  });
  // The inputs keep step="any" so any typed value is valid; the arrow keys nudge by 1% of the value instead of by 1.
  form.addEventListener('keydown', (e) => {
    const input = e.target as HTMLInputElement;
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (!(PARAM_KEYS as readonly string[]).includes(input.name)) return;
    e.preventDefault();
    const x = view.params[input.name as (typeof PARAM_KEYS)[number]];
    const nudge = (e.key === 'ArrowUp' ? 1 : -1) * (x === 0 ? 0.01 : Math.abs(x) * 0.01);
    show({ ...view, params: { ...view.params, [input.name]: x + nudge } });
  });
  anchor.addEventListener('change', () => {
    const a = ANCHORS[anchor.value]!;
    // The anchor only decides botC; the other params stay as the viewer set them.
    show({ ...view, anchor: a, params: { ...view.params, botC: fit(extremes, { anchor: a }).botC } });
  });
  preset.addEventListener('change', () => {
    const name = PRESETS.find((k) => k === preset.value);
    if (name) show({ ...presets[name], ...display(view) });
  });
  candles.addEventListener('change', () => show({ ...view, candles: candles.checked }));
  candleSize.addEventListener('change', () => show({ ...view, candleSize: candleSize.value as CandleSize }));
  // Reset restores the model; the candle settings belong to the chart and stay.
  field<HTMLButtonElement>('reset').addEventListener('click', () => show({ ...presets.latest, ...display(view) }));

  render(view);
  return view;
}
