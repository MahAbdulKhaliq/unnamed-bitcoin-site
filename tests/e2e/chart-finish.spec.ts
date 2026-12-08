// The trading-chart finish: the price axis on the right, its tags at the latest day, today's guide, and the crosshair's axis labels.
import { expect, test, type Page } from './test.ts';
import { formatPrice } from '../../src/lib/chart/format.ts';
import { bands } from '../../src/modules/power-law/model/bands.ts';
import { open, parseTip, pointOf, tAt, type Handle } from './chart-page.ts';

const hook = <T>(page: Page, fn: (h: Handle) => T) => page.evaluate(`(${fn.toString()})(window.__powerLaw)`) as Promise<T>;

test('the price axis is on the right, with a tag per line at the latest day and today in amber', async ({ page }) => {
  const data = await open(page, 1440);
  const axis = await hook(page, (h) => ({ y: (h.chart.scales.y as unknown as { left: number }).left, right: h.chart.chartArea.right }));
  expect(axis.y).toBeGreaterThanOrEqual(axis.right - 1);
  const [lastT, lastClose] = data.prices.at(-1)!;
  const line = bands(data.params);
  const tags = Object.fromEntries((await hook(page, (h) => h.tags())).map((t) => [t.id, t]));
  expect(Object.keys(tags).sort()).toEqual(['bottom', 'fair', 'today', 'top']);
  for (const k of ['top', 'fair', 'bottom'] as const) {
    expect(tags[k]!.value / line[k](lastT), k).toBeCloseTo(1, 10);
    expect(tags[k]!.text).toBe(formatPrice(line[k](lastT)));
  }
  expect(tags.today!.value).toBe(lastClose);
  // Stacked in value order: the higher price sits higher, never on top of another tag.
  const ys = ['top', 'fair', 'today', 'bottom'].map((k) => tags[k]!).sort((a, b) => b.value - a.value).map((t) => t.y);
  for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!).toBeGreaterThanOrEqual(18 - 0.01);
  // Hiding a line in the legend drops its tag.
  await page.locator('.legend').getByRole('button', { name: 'Fair', exact: true }).click();
  expect((await hook(page, (h) => h.tags())).map((t) => t.id)).not.toContain('fair');
});

test('zoomed into the past, the tags give the lines and the close at the last visible day, out of amber', async ({ page }) => {
  const data = await open(page, 1440);
  const [from, to] = [tAt('2024-01-01'), tAt('2024-03-31') + 0.4];
  await page.evaluate(([a, b]) => (window as unknown as { __powerLaw: Handle }).__powerLaw.setRange({ x: [a, b], y: null }), [from, to] as const);
  const [lastT, lastClose] = data.prices.findLast(([t]) => t <= to)!;
  expect(lastT).toBe(tAt('2024-03-31'));
  const line = bands(data.params);
  const tags = Object.fromEntries((await hook(page, (h) => h.tags())).map((t) => [t.id, t]));
  for (const k of ['top', 'fair', 'bottom'] as const) {
    if (tags[k]) expect(tags[k]!.value / line[k](lastT), k).toBeCloseTo(1, 10);
  }
  expect(tags.today!.value).toBe(lastClose);
  expect(tags.today!.text).toBe(formatPrice(lastClose));
  const amber = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--today').trim());
  expect(tags.today!.color).not.toBe(amber);
  expect((await hook(page, (h) => h.guide()))?.value).toBe(lastClose);
  // Back to the whole chart: today again, in amber.
  await hook(page, (h) => h.resetZoom());
  const back = (await hook(page, (h) => h.tags())).find((t) => t.id === 'today')!;
  expect(back.value).toBe(data.prices.at(-1)![1]);
  expect(back.color).toBe(amber);
});

test('the crosshair labels the axes: the same day as the tooltip, and the price at the cursor', async ({ page }) => {
  const data = await open(page, 1440);
  const [t, close] = data.prices.find(([x]) => x === tAt('2021-04-14'))!;
  const { x, y } = await pointOf(page, t, close);
  await page.mouse.move(x, y);
  const tip = parseTip(await page.locator('#tt').innerText());
  const labels = await hook(page, (h) => h.crosshair());
  expect(labels).not.toBeNull();
  expect(labels!.date).toBe(tip.title);
  // The price within a pixel of the cursor: the pointer event reports whole pixels.
  const [hi, lo] = await page.evaluate((py) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    const top = chart.canvas.getBoundingClientRect().top;
    return [chart.scales.y!.getValueForPixel(py - top - 1), chart.scales.y!.getValueForPixel(py - top + 1)];
  }, y);
  const shown = Number(labels!.price.replace(/[$,]/g, ''));
  expect(shown).toBeGreaterThanOrEqual(lo * 0.999);
  expect(shown).toBeLessThanOrEqual(hi * 1.001);
  await page.mouse.move(5, 5);
  expect(await hook(page, (h) => h.crosshair())).toBeNull();
});
