import { expect, test } from '@playwright/test';

test('power-law preview draws the chart, credits the data and is not indexable', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/power-law/');
  await expect(page.locator('#chart canvas')).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.getByText('CC BY-NC 4.0')).toBeVisible();
  await expect(page.getByText('not a forecast')).toBeVisible();
  expect(errors).toEqual([]);
});
