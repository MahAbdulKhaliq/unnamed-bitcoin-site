import { expect, test } from '@playwright/test';

test('home page renders and is not indexable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bitcoin research');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});
