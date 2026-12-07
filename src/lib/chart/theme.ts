/** Series colours shared by every chart. */
// up and down are the candle colours: at least 3:1 against both plot panels (#f4f3ef light, #232322 dark).
export const COLORS = { price: '#888780', top: '#eb6834', fair: '#008300', bottom: '#2a78d6', excluded: '#b4b2a9', up: '#15803d', down: '#dc2626' } as const;

/** The page's current axis and text colours, read from the CSS variables the layout sets for light and dark mode. */
export function readTheme(el: Element = document.documentElement) {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return { text: v('--text'), text2: v('--text2'), muted: v('--muted'), grid: v('--grid') };
}
export type Theme = ReturnType<typeof readTheme>;
