import { expect, test } from '@playwright/test';
import { navModules } from '../../src/modules/registry.ts';

test('home page renders and is not indexable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bitcoin research');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('each live module has a block with its link, summary and a dated figure that matches its own page', async ({ page }) => {
  await page.goto('/');
  for (const m of navModules()) {
    const block = page.locator(`li[data-module="${m.id}"]`);
    await expect(block.getByRole('link', { name: m.title })).toHaveAttribute('href', `/${m.id}/`);
    await expect(block).toContainText(m.summary);
  }
  const pl = (await page.locator('li[data-module="power-law"] [data-figure]').innerText());
  const pct = (await page.locator('li[data-module="percentile"] [data-figure]').innerText());
  await page.goto('/percentile/');
  const close = await page.locator('[data-latest-close]').innerText();
  const ratio = await page.locator('[data-latest-ratio]').innerText();
  const fair = await page.locator('[data-latest-fair]').innerText();
  const share = await page.locator('[data-facts=close] [data-below]').innerText();
  const date = (await page.locator('[data-facts=close]').innerText()).match(/to (\w{3} \d+, \d{4})/)![1]!;
  expect(pl).toBe(`On ${date} the close of ${close} is ${ratio} the fair price of ${fair}.`);
  expect(pct).toContain(`On ${date}, ${share} of`);
});
