import { readFileSync } from 'node:fs';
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

test('About: figures from the data, a timeline with its stops, who built it, and no GitHub link', async ({ page }) => {
  await page.goto('/about/');
  const rows = (JSON.parse(readFileSync(new URL('../../data/prices/btc-usd.json', import.meta.url), 'utf8')) as { rows: unknown[] }).rows;
  const halvings = (JSON.parse(readFileSync(new URL('../../data/chain/halvings.json', import.meta.url), 'utf8')) as { past: unknown[] }).past;
  await expect(page.locator('[data-figure=closes]')).toHaveText(rows.length.toLocaleString('en-US'));
  await expect(page.locator('[data-figure=halvings]')).toHaveText(String(halvings.length));
  await expect(page.locator('[data-figure=accounts]')).toHaveText('0');
  expect(Number(await page.locator('[data-figure=extremes]').innerText())).toBeGreaterThan(4);
  // The timeline is a described image, and its stops are text: genesis, first price, each halving, the last close.
  await expect(page.getByRole('img', { name: /genesis block/ })).toHaveCount(1);
  await expect(page.locator('[data-stops] li')).toHaveCount(halvings.length + 3);
  await expect(page.locator('[data-stops] li').first()).toContainText('Genesis block');
  await expect(page.locator('[data-stops] li').last()).toContainText('Last close');
  await expect(page.getByRole('heading', { name: 'Who built this' })).toBeVisible();
  await expect(page.locator('[data-builder]')).toContainText('Mahmood Abdul-Khaliq');
  await expect(page.locator('a[href*="github.com"]')).toHaveCount(0);
  // Credits fold away and come back.
  const credits = page.getByRole('button', { name: /Credits/ });
  await expect(credits).toHaveAttribute('aria-expanded', 'true');
  await credits.click();
  await expect(page.locator('[data-credits]')).toBeHidden();
  await credits.click();
  await expect(page.locator('[data-credits]')).toBeVisible();
});

test('About: every timeline stop label stays inside the content at any width', async ({ page }) => {
  await page.goto('/about/');
  for (const width of [1440, 1100, 960, 901, 375]) {
    await page.setViewportSize({ width, height: 900 });
    const [right, overflow] = await page.locator('[data-stops]').evaluate((ol) => [ol.getBoundingClientRect().right, Math.max(...[...ol.children].map((li) => li.getBoundingClientRect().right))]);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(right + 0.5);
  }
});
