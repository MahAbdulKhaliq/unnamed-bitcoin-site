import { expect, test } from 'vitest';
import { COLORS, PLOT } from './theme.ts';

/** WCAG relative luminance of a #rrggbb colour. */
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

test('every series colour holds 3:1 or more against the plot', () => {
  for (const [name, c] of Object.entries(COLORS)) expect(contrast(c, PLOT), name).toBeGreaterThanOrEqual(3);
});

test('the plot matches the page token', async () => {
  const { readFileSync } = await import('node:fs');
  expect(readFileSync('src/styles/site.css', 'utf8')).toContain(`--plot: ${PLOT};`);
});
