// D2.2: marker labels never overlap each other or leave the plot, at any width, and wide charts label every
// confirmed extreme. The boxes come from the chart's own record of what it drew (window.__powerLaw.labels()).
import { expect, test, type Page } from '@playwright/test';
import { open, type Handle } from './chart-page.ts';

type Box = { id: string; text: string; x: number; y: number; w: number; h: number };
const drawn = (page: Page) =>
  page.evaluate(() => {
    const h = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    return { labels: h.labels() as Box[], area: h.chart.chartArea };
  });
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const [width, path] of [[1280, '/power-law/'], [375, '/power-law/'], [320, '/power-law/'], [1280, '/power-law/?u=1&projection=prototype']] as const) {
  test(`${width} px ${path}: labels stay inside the plot and never overlap`, async ({ page }) => {
    await open(page, width, path);
    const { labels, area } = await drawn(page);
    expect(labels.length).toBeGreaterThan(0);
    for (const a of labels) {
      expect(a.x).toBeGreaterThanOrEqual(area.left);
      expect(a.x + a.w).toBeLessThanOrEqual(area.right);
      expect(a.y).toBeGreaterThanOrEqual(area.top);
      expect(a.y + a.h).toBeLessThanOrEqual(area.bottom);
      for (const b of labels) if (a !== b) expect(overlap(a, b), `${a.text} overlaps ${b.text}`).toBe(false);
    }
  });
}

test('at 1280 px every confirmed cycle top and bottom keeps its label', async ({ page }) => {
  const data = await open(page, 1280);
  const confirmed = data.extremes.filter((e) => e.status === 'confirmed').length;
  const { labels } = await drawn(page);
  expect(labels.filter((l) => l.id.startsWith('Cycle ')).length).toBe(confirmed);
});
