import { expect, test } from './test.ts';
import { navModules } from '../../src/modules/registry.ts';

test('home page renders and is not indexable', async ({ page }) => {
  await page.goto('/');
  // The name is drawn with the Bitcoin sign but read (and named) as plain text.
  await expect(page.getByRole('heading', { level: 1, name: 'Unnamed Bitcoin Site', exact: true })).toBeVisible();
  await expect(page.locator('h1 [aria-hidden="true"]')).toHaveText('Unnamed ₿itcoin Site');
  // Each word's first letter in Bitcoin orange, in the heading and the top bar.
  for (const where of ['h1', '.site-name']) {
    const initials = page.locator(`${where} .site-mark .initial`);
    await expect(initials).toHaveText(['U', '₿', 'S']);
    for (const c of await initials.evaluateAll((els) => els.map((e) => getComputedStyle(e).color))) expect(c).toBe('rgb(247, 147, 26)');
  }
  await expect(page.getByRole('link', { name: 'Unnamed Bitcoin Site', exact: true })).toHaveAttribute('href', '/');
  await expect(page).toHaveTitle('Unnamed Bitcoin Site');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('the power-law study is the summary panel, and every other live module gets a block with its link and summary', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('li[data-module="power-law"]')).toHaveCount(0);
  await expect(page.locator('[data-home-summary]').getByRole('link', { name: 'Open the power-law chart' })).toHaveAttribute('href', '/power-law/');
  const others = navModules().filter((m) => m.id !== 'power-law');
  await expect(page.locator('li[data-module]')).toHaveCount(others.length);
  for (const m of others) {
    const block = page.locator(`li[data-module="${m.id}"]`);
    await expect(block.getByRole('link', { name: m.title })).toHaveAttribute('href', `/${m.id}/`);
    await expect(block).toContainText(m.summary);
  }
  await expect(page.locator('.lede')).toContainText('More Bitcoin studies will join it');
});

test('the summary panel is dated and sided like the power-law page', async ({ page }) => {
  // The power-law page ranks the same last close (the e2e fixture serves no live price).
  await page.goto('/power-law/');
  const date = (await page.locator('[data-standing-detail]').innerText()).match(/\(the (\w{3} \d+, \d{4}) close\)/)![1]!;
  const verb = (await page.locator('#standing-headline').getAttribute('data-standing-headline')) === 'below' ? 'worse' : 'better';
  await page.goto('/');
  const panel = page.locator('[data-home-summary]');
  await expect(panel.locator('.aside')).toHaveText(`${date} close`);
  await expect(panel.locator('.summary-head')).toContainText(`Bitcoin is ${verb} than`);
});

test('the summary panel ranks the last close like the power-law page and its small chart links there', async ({ page }) => {
  await page.goto('/power-law/');
  const share = await page.locator('#standing-headline [data-share]').innerText();
  await page.goto('/');
  const panel = page.locator('[data-home-summary]');
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Where Bitcoin stands');
  await expect(panel.locator('[data-home-share]')).toHaveText(share);
  await expect(panel.locator('.summary-head')).toHaveText(new RegExp(`^Bitcoin is (worse|better) than ${share.replace('.', '\\.')} of days since the \\d{4} halving\\.$`));
  const chart = panel.getByRole('link', { name: /^Power-law chart:/ });
  await expect(chart).toHaveAttribute('href', '/power-law/');
  // Four lines (top, fair, bottom, price), no fill, and today's dot at the right end of the price line.
  const svg = chart.locator('svg[data-spark]');
  expect(await svg.locator('path').count()).toBe(4);
  for (const fill of await svg.locator('path').evaluateAll((ps) => ps.map((p) => getComputedStyle(p).fill))) expect(fill).toBe('none');
  const [end, dot] = await svg.evaluate((s) => {
    const price = s.querySelector('[data-spark-price]')!.getAttribute('d')!;
    const last = price.slice(price.lastIndexOf('L') + 1).split(' ').map(Number);
    const c = s.querySelector('[data-spark-today]')!;
    return [last, [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))]];
  });
  expect(Math.abs(end[0]! - dot[0]!)).toBeLessThan(0.1);
  expect(Math.abs(end[1]! - dot[1]!)).toBeLessThan(0.1);
});
