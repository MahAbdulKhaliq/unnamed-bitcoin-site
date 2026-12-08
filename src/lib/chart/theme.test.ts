import { expect, test } from 'vitest';
import { COLORS, PALETTES, PLOTS, paletteCss } from './theme.ts';

/** WCAG relative luminance of a #rrggbb colour. */
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

test('every series colour holds 3:1 or more against its own plot, in both schemes', () => {
  for (const s of ['dark', 'light'] as const) {
    for (const [name, c] of Object.entries(PALETTES[s])) expect(contrast(c, PLOTS[s]), `${s} ${name}`).toBeGreaterThanOrEqual(3);
  }
});

test('both palettes name the same series, and COLORS is the dark one', () => {
  expect(Object.keys(PALETTES.light)).toEqual(Object.keys(PALETTES.dark));
  expect(COLORS).toBe(PALETTES.dark);
});

test('the palette CSS gives every series a variable in each scheme', () => {
  const css = paletteCss();
  for (const [k, v] of Object.entries(PALETTES.dark)) expect(css).toMatch(new RegExp(`^:root\\{[^}]*--c-${k}:${v}`));
  for (const [k, v] of Object.entries(PALETTES.light)) expect(css).toContain(`--c-${k}:${v}`);
});

test('the plots match the page tokens', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync('src/styles/site.css', 'utf8');
  expect(css).toContain(`--plot: ${PLOTS.dark};`);
  expect(css).toMatch(new RegExp(`data-scheme=light\\][^}]*--plot: ${PLOTS.light};`));
});
