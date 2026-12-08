import { scheme, type Scheme } from '../settings.ts';

/**
 * Series colours shared by every chart, one palette per scheme, each tuned for its plot (PLOTS). Every colour holds
 * at least 3:1 against its plot (theme.test.ts). up and down are the candle colours. Amber is not here: it is
 * reserved for today (the page's --today).
 */
export const PALETTES = {
  dark: { price: '#c9d1d9', top: '#f0883e', fair: '#3fb950', bottom: '#58a6ff', excluded: '#8b949e', up: '#26a69a', down: '#ef5350' },
  light: { price: '#3a4048', top: '#c2410c', fair: '#1a7f37', bottom: '#0969da', excluded: '#6e7781', up: '#0e7c70', down: '#c93c37' },
} as const satisfies Record<Scheme, Record<string, string>>;
export type Palette = (typeof PALETTES)[Scheme];
export type Series = keyof Palette;

/** The dark palette, for code that needs one fixed set (server-rendered markup uses the --c-* variables instead). */
export const COLORS = PALETTES.dark;

/** The palette of the page's current scheme. Browser only. */
export const colors = (): Palette => PALETTES[scheme()];

/** The plot backgrounds the colours are checked against (the page's --plot in each scheme). */
export const PLOTS = { dark: '#11161c', light: '#fdfcf8' } as const satisfies Record<Scheme, string>;
export const PLOT = PLOTS.dark;

/** The palettes as CSS variables (--c-top, …): dark on :root, light under data-scheme=light. The layout injects it. */
export function paletteCss(): string {
  const vars = (p: Palette) => Object.entries(p).map(([k, v]) => `--c-${k}:${v}`).join(';');
  return `:root{${vars(PALETTES.dark)}}:root[data-scheme=light]{${vars(PALETTES.light)}}`;
}

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The text ink for a label filled with `fill` (#rrggbb): near-black or white, whichever contrasts more. */
export const inkOn = (fill: string) => ((luminance(fill) + 0.05) / 0.05 >= 1.05 / (luminance(fill) + 0.05) ? '#0b0e11' : '#ffffff');

/** The site's face (the page's --font) for text drawn on a canvas, which cannot read CSS variables. */
export const FONT_FAMILY = '"IBM Plex Sans Variable", "IBM Plex Sans Fallback", system-ui, sans-serif';
/** A canvas font string in the site's face. */
export const canvasFont = (px: number, weight = 400) => `${weight} ${px}px ${FONT_FAMILY}`;

/** The page's current axis and text colours, read from the CSS variables the layout sets. */
export function readTheme(el: Element = document.documentElement) {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return { text: v('--text'), text2: v('--text2'), muted: v('--muted'), grid: v('--grid'), today: v('--today'), plot: v('--plot'), ttBg: v('--tt-bg') };
}
export type Theme = ReturnType<typeof readTheme>;

/** Each series as its CSS variable (var(--c-top), …), for server-rendered markup that should follow the scheme. */
export const SERIES_VAR = Object.fromEntries(Object.keys(PALETTES.dark).map((k) => [k, `var(--c-${k})`])) as Record<Series, string>;
