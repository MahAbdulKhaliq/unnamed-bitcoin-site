/** Series colours shared by every chart, tuned for the dark plot (PLOT). Each holds at least 3:1 against it (theme.test.ts). */
// up and down are the candle colours. Amber is not here: it is reserved for today (the page's --today).
export const COLORS = { price: '#c9d1d9', top: '#f0883e', fair: '#3fb950', bottom: '#58a6ff', excluded: '#8b949e', up: '#26a69a', down: '#ef5350' } as const;

/** The site's face (the page's --font) for text drawn on a canvas, which cannot read CSS variables. */
export const FONT_FAMILY = '"IBM Plex Sans Variable", "IBM Plex Sans Fallback", system-ui, sans-serif';
/** A canvas font string in the site's face. */
export const canvasFont = (px: number, weight = 400) => `${weight} ${px}px ${FONT_FAMILY}`;

/** The plot background the colours are checked against (the page's --plot). */
export const PLOT = '#11161c';

/** The page's current axis and text colours, read from the CSS variables the layout sets. */
export function readTheme(el: Element = document.documentElement) {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return { text: v('--text'), text2: v('--text2'), muted: v('--muted'), grid: v('--grid'), today: v('--today') };
}
export type Theme = ReturnType<typeof readTheme>;
