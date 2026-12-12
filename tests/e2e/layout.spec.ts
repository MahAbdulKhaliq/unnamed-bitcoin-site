import { readFileSync } from 'node:fs';
import { corsJson, expect, LIVE_API, test } from './test.ts';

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

test('a shared link gets a preview: LinkedInBot may crawl, og tags point at a served image', async ({ page, request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toMatch(/User-agent: LinkedInBot\s+Allow: \//);
  expect(robots).toMatch(/User-agent: \*\s+Disallow: \//);
  await page.goto('/power-law/');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://unnamed-bitcoin-site.vercel.app/power-law/');
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Unnamed Bitcoin Site$/);
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toBe('https://unnamed-bitcoin-site.vercel.app/og.png');
  expect((await request.get(new URL(image!).pathname)).status()).toBe(200);
});

test('the site icons are served', async ({ page, request }) => {
  await page.goto('/');
  const hrefs = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll((ls) => ls.map((l) => l.getAttribute('href')!));
  expect(hrefs).toEqual(['/favicon.ico', '/icon-192.png', '/apple-touch-icon.png']);
  for (const href of hrefs) {
    const res = await request.get(href);
    expect(res.status()).toBe(200);
    expect((await res.body()).length).toBeGreaterThan(1000);
  }
});

test('the gear never wraps under the name: a row too narrow for it shortens the name to U₿S', async ({ page }) => {
  // A live price shows both prices, the row at its widest.
  await page.route(LIVE_API, (route) =>
    route.fulfill(corsJson({ data: route.request().url().includes('ReferenceRateUSD') ? [{ time: new Date().toISOString(), ReferenceRateUSD: '147669.12' }] : [] })),
  );
  const header = page.locator('.site-header');
  const mark = header.locator('.site-mark');
  for (const [width, compact] of [[300, true], [320, true], [375, false], [414, false], [800, false], [1280, false]] as const) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/power-law/');
    await expect(page.locator('#site-live')).toBeVisible();
    const gear = await header.locator('.gear').boundingBox();
    const name = await header.locator('.site-name').boundingBox();
    expect(gear!.y, `gear on the first row at ${width} px`).toBeLessThan(name!.y + name!.height);
    await expect(mark).toHaveText(compact ? 'U₿S' : 'Unnamed ₿itcoin Site', { useInnerText: true });
    // The initials keep their orange.
    await expect(mark.locator('.initial')).toHaveText(['U', '₿', 'S']);
  }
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

test('About: a timeline with its stops, who built it, the credits in view, the source link, and no figures', async ({ page }) => {
  await page.goto('/about/');
  const halvings = (JSON.parse(readFileSync(new URL('../../data/chain/halvings.json', import.meta.url), 'utf8')) as { past: unknown[] }).past;
  // The owner dropped the figures row (2026-12-08): the page stays simple.
  await expect(page.locator('[data-figure]')).toHaveCount(0);
  await expect(page.getByText('Accounts needed')).toHaveCount(0);
  // The timeline is a described image, and its stops are text: genesis, first price, each halving, the last close.
  await expect(page.getByRole('img', { name: /genesis block/ })).toHaveCount(1);
  await expect(page.locator('[data-stops] li')).toHaveCount(halvings.length + 3);
  await expect(page.locator('[data-stops] li').first()).toContainText('Genesis block');
  await expect(page.locator('[data-stops] li').last()).toContainText('Last close');
  await expect(page.locator('[data-builder]')).toContainText('Mahmood Abdul-Khaliq');
  // The repo went public on 2026-12-08: one link to it, beside the portfolio link.
  await expect(page.locator('a[href*="github.com"]')).toHaveCount(1);
  await expect(page.locator('[data-builder] [data-repo-link]')).toHaveAttribute('href', 'https://github.com/MahAbdulKhaliq/unnamed-bitcoin-site');
  await expect(page.getByRole('heading', { name: 'Credits' })).toBeVisible();
  await expect(page.locator('[data-credits]')).toBeVisible();
});


test('phones fold the nav into a menu that opens, closes on Esc or a tap outside, and unfolds on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/power-law/');
  const nav = page.getByRole('navigation', { name: 'Modules' });
  const menu = page.getByRole('button', { name: 'Menu' });
  await expect(nav).toBeHidden();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  // The bar is one row: name, prices, gear and menu button.
  expect((await page.locator('.site-header').boundingBox())!.height).toBeLessThan(60);
  // Reduced motion (the suite default): it opens at once, with no animation.
  await menu.click();
  expect(await nav.evaluate((n) => n.getAnimations().length)).toBe(0);
  await expect(nav).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('link', { name: 'Power-law bands' })).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator('main h1').click();
  await expect(nav).toBeHidden();
  // Opened, then widened past the phone width: the nav is back in the bar and the button is gone.
  await menu.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(nav).toBeVisible();
  await expect(page.locator('#menu-toggle')).toBeHidden();
  await page.setViewportSize({ width: 375, height: 760 });
  await expect(nav).toBeHidden();
  await expect(page.locator('#menu-toggle')).toHaveAttribute('aria-expanded', 'false');
});
test('About fits one desktop screen, with no vertical scroll', async ({ page }) => {
  // Fresh data, so the staleness notice (its own test in staleness.spec) does not depend on the day the suite runs.
  const last = (JSON.parse(readFileSync('data/prices/btc-usd.json', 'utf8')) as { rows: [string, number][] }).rows.at(-1)![0];
  await page.clock.setFixedTime(new Date(`${last}T12:00:00Z`));
  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/about/');
    const [scroll, inner] = await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight]);
    expect(scroll, `${width}x${height}`).toBeLessThanOrEqual(inner);
  }
});

test('About: every timeline stop label stays inside the content at any width', async ({ page }) => {
  await page.goto('/about/');
  for (const width of [1440, 1100, 960, 901, 375]) {
    await page.setViewportSize({ width, height: 900 });
    const [right, overflow] = await page.locator('[data-stops]').evaluate((ol) => [ol.getBoundingClientRect().right, Math.max(...[...ol.children].map((li) => li.getBoundingClientRect().right))]);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(right + 0.5);
  }
});
