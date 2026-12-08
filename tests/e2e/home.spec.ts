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
  await expect(panel.getByRole('link', { name: 'Open the power-law chart' })).toHaveAttribute('href', '/power-law/');
  // One chart, drawn in the field behind the reading: four lines (top, fair, bottom, price) ending at the last close,
  // the three lines carried on dotted, and today's amber dot at the price's end.
  await expect(panel.locator('svg[data-spark]')).toHaveCount(0);
  const field = panel.getByRole('img', { name: /^Power-law chart:/ });
  await expect(field).toHaveAttribute('data-field', '');
  const chart = JSON.parse((await field.getAttribute('data-chart'))!) as { series: { key: string; points: [number, number][] }[]; projections: { key: string; points: [number, number][] }[]; today: [number, number] };
  expect(chart.series.map((s) => s.key)).toEqual(['top', 'fair', 'bottom', 'price']);
  expect(chart.projections.map((s) => s.key)).toEqual(['top', 'fair', 'bottom']);
  const price = chart.series.find((s) => s.key === 'price')!.points;
  expect(price.at(-1)).toEqual(chart.today);
  expect(new Date(chart.projections[0]!.points.at(-1)![0]).toISOString().slice(0, 10)).toBe('2030-01-01');
  const at = await page.evaluate(() => (window as unknown as { __field: { todayAt(): [number, number] } }).__field.todayAt());
  const pixel = await field.evaluate((c: HTMLCanvasElement, [x, y]) => {
    const k = c.width / c.getBoundingClientRect().width;
    return [...c.getContext('2d')!.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data];
  }, at);
  const today = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--today').trim());
  expect(pixel.slice(0, 3)).toEqual([1, 3, 5].map((i) => parseInt(today.slice(i, i + 2), 16)));
});
