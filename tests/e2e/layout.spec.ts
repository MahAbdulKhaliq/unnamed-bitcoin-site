import { expect, test } from './test.ts';

const pages = ['/', '/power-law/', '/power-law/validation/', '/percentile/'];

for (const path of pages) {
  test(`${path} has the shared header, nav and footer, and is not indexable`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('This is not financial advice.');
    await expect(footer).toContainText('Coin Metrics');
    await expect(footer.getByRole('link', { name: 'CC BY-NC 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-nc/4.0/');
    // Only live modules appear, in registry order.
    await expect(page.getByRole('navigation', { name: 'Modules' }).getByRole('link')).toHaveText(['Power-law bands', 'Percentile']);
  });
}

test('the site icon is served', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="icon"]').getAttribute('href');
  expect((await request.get(href!)).status()).toBe(200);
});

test('the current module is marked in the nav', async ({ page }) => {
  await page.goto('/power-law/');
  await expect(page.getByRole('navigation', { name: 'Modules' }).getByRole('link', { name: 'Power-law bands' })).toHaveAttribute('aria-current', 'page');
});

test('light and dark mode follow the system setting', async ({ page }) => {
  const background = async (scheme: 'light' | 'dark') => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  };
  const light = await background('light');
  const dark = await background('dark');
  expect(light).not.toBe(dark);
  expect(dark).toBe('rgb(26, 26, 25)');
});
