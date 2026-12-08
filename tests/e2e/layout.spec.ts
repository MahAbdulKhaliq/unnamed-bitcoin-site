import { expect, test } from './test.ts';

const pages = ['/', '/power-law/', '/power-law/validation/', '/about/'];

for (const path of pages) {
  test(`${path} has the shared header, nav and footer, and is not indexable`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('This is not financial advice.');
    await expect(footer).toContainText('Coin Metrics');
    await expect(footer.getByRole('link', { name: 'CC BY-NC 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-nc/4.0/');
    // Live modules appear in registry order, then About.
    await expect(page.getByRole('navigation', { name: 'Modules' }).getByRole('link')).toHaveText(['Power-law bands', 'About']);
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

// The theme defaults to System (owner, 2026-12-08): graphite in a dark setting, warm paper in a light one.
test('the site follows the system setting by default', async ({ page }) => {
  for (const [scheme, bg] of [['light', 'rgb(246, 244, 238)'], ['dark', 'rgb(15, 18, 22)']] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), scheme).toBe(bg);
  }
});

test('About is in the nav and leads back to the portfolio', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Modules' }).getByRole('link', { name: 'About' }).click();
  await expect(page).toHaveURL(/\/about\/$/);
  await expect(page).toHaveTitle('About · Unnamed Bitcoin Site');
  await expect(page.getByRole('navigation', { name: 'Modules' }).getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: /portfolio/ })).toHaveAttribute('href', 'https://mahabdulkhaliq.github.io/');
  expect((await request.get('/about/')).status()).toBe(200);
});

test('About credits the work that inspired the site and no longer says how it is built', async ({ page }) => {
  await page.goto('/about/');
  const credits = page.locator('[data-credits]');
  for (const href of ['https://charts.bitbo.io/long-term-power-law/', 'https://x.com/Giovann35084111', 'https://www.reddit.com/user/Econophysicist1', 'https://betirement.com/', 'https://btcpowerlaw.nl/']) {
    await expect(credits.locator(`a[href="${href}"]`)).toHaveCount(1);
  }
  await expect(page.getByRole('heading', { name: 'How it is built' })).toHaveCount(0);
});
