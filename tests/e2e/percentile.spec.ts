// 6.1: the percentile page. Expected values come from the committed data and the model, never from the page.
import { expect, test } from '@playwright/test';
import halvingsJson from '../../data/chain/halvings.json' with { type: 'json' };
import pricesJson from '../../data/prices/btc-usd.json' with { type: 'json' };
import { formatPrice } from '../../src/lib/chart/format.ts';
import type { BtcHalvings, BtcUsdDaily } from '../../src/lib/data/types.ts';
import { parseUtcDate } from '../../src/lib/time.ts';
import { percentileReport } from '../../src/modules/percentile/model/percentile.ts';
import { rangeChart } from '../../src/modules/percentile/ui/rangeChart.ts';
import { bands, latestFit } from '../../src/modules/power-law/public.ts';

const prices = (pricesJson as BtcUsdDaily).rows;
const halvings = (halvingsJson as BtcHalvings).past.map((h) => parseUtcDate(h.date));
const { params } = latestFit(prices, halvings, parseUtcDate(prices.at(-1)![0]));
const report = percentileReport(prices, halvings, bands(params).fair);
const pct = (k: number, n: number) => `${((k / n) * 100).toFixed(1)}%`;

test('the headline counts every close and places the latest one, overall and against fair', async ({ page }) => {
  await page.goto('/percentile/');
  const close = page.locator('[data-facts=close]');
  const { n, below, above } = report.close.all.position;
  expect(n).toBe(prices.length);
  await expect(close.locator('[data-n]')).toHaveText(n.toLocaleString('en-US'));
  await expect(close.locator('[data-below]')).toHaveText(pct(below, n));
  await expect(close.locator('[data-above]')).toHaveText(pct(above, n));
  await expect(close.locator('[data-latest-close]')).toHaveText(formatPrice(prices.at(-1)![1]));
  // Words keep their spaces around the bold figures.
  await expect(close).toHaveText(/\d{4}, \d+\.\d% were below the latest close of \$[\d,]+ and \d+\.\d% above it\.$/);
  const fair = page.locator('[data-facts=fair]');
  await expect(fair.locator('[data-latest-ratio]')).toHaveText(`${report.latest.ratio.toFixed(2)}×`);
  await expect(fair.locator('[data-below]')).toHaveText(pct(report.toFair.all.position.below, n));
});

test('each table has one row per halving era plus all days, and the eras add up', async ({ page }) => {
  await page.goto('/percentile/');
  for (const [key, data] of [['close', report.close], ['fair', report.toFair]] as const) {
    const rows = page.locator(`table[data-table=${key}] tbody tr`);
    await expect(rows).toHaveCount(halvings.length + 2);
    await expect(rows.locator('td:first-child')).toHaveText([...data.eras.map((e) => e.label), 'All days']);
    expect(data.eras.reduce((s, e) => s + e.position.n, 0)).toBe(prices.length);
    const median = rows.last().locator('td').nth(8);
    await expect(median).toHaveText(key === 'close' ? formatPrice(data.all.bands[2]!) : `${data.all.bands[2]!.toFixed(2)}×`);
  }
});

test('the module is in the nav and on the home page, from its manifest', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('link', { name: 'Percentile' })).toHaveAttribute('href', '/percentile/');
  await page.getByRole('navigation', { name: 'Modules' }).getByRole('link', { name: 'Percentile' }).click();
  await expect(page).toHaveURL(/\/percentile\/$/);
  await expect(page.getByRole('navigation', { name: 'Modules' }).getByRole('link', { name: 'Percentile' })).toHaveAttribute('aria-current', 'page');
});

test('each range chart has one row per table row, the latest value line, and (for the ratio) the 1× line', async ({ page }) => {
  await page.goto('/percentile/');
  for (const [key, data, latestValue] of [['close', report.close, report.latest.close], ['fair', report.toFair, report.latest.ratio]] as const) {
    const fig = page.locator(`figure[data-range=${key}]`);
    const labels = await page.locator(`table[data-table=${key}] tbody td:first-child`).allInnerTexts();
    await expect(fig.locator('[data-row]')).toHaveCount(labels.length);
    expect(await fig.locator('[data-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-row')))).toEqual(labels);
    const chart = rangeChart([...data.eras, data.all], { latest: latestValue, ...(key === 'fair' ? { reference: 1 } : {}) });
    const left = async (sel: string) => parseFloat((await fig.locator(sel).getAttribute('style'))!.replace('left:', ''));
    expect(await left('[data-latest]')).toBeCloseTo(chart.latest, 1);
    if (key === 'fair') expect(await left('[data-reference]')).toBeCloseTo(chart.reference!, 1);
    else await expect(fig.locator('[data-reference]')).toHaveCount(0);
    await expect(fig.locator('figcaption')).toContainText(key === 'close' ? formatPrice(report.latest.close) : `${report.latest.ratio.toFixed(2)}×`);
  }
});

for (const width of [1280, 375, 320]) {
  test(`${width} px: range chart axis labels never touch`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/percentile/');
    for (const fig of await page.locator('figure.range').all()) {
      const boxes = (await fig.locator('.range-axis span').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect().toJSON()))) as DOMRect[];
      expect(boxes.length).toBeGreaterThanOrEqual(3);
      for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.left).toBeGreaterThan(boxes[i - 1]!.right + 2);
    }
  });
}
