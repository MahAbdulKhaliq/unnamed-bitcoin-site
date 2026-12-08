import { expect, test } from './test.ts';
import { navModules } from '../../src/modules/registry.ts';

test('home page renders and is not indexable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Unnamed Bitcoin Site');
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
  // The power-law page ranks the same last close (the e2e fixture serves no live price), so the share matches its headline.
  await page.goto('/power-law/');
  const share = await page.locator('#standing-headline [data-share]').innerText();
  const date = (await page.locator('[data-standing-detail]').innerText()).match(/\(the (\w{3} \d+, \d{4}) close\)/)![1]!;
  const verb = (await page.locator('#standing-headline').getAttribute('data-standing-headline')) === 'below' ? 'worse' : 'better';
  expect(pl).toMatch(new RegExp(`^On ${date} the close of \\$[\\d,]+ is \\d+\\.\\d\\d× the fair price of \\$[\\d,]+, ${verb} than ${share.replace('.', '\\.')} of days since the \\d{4} halving\\.$`));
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
