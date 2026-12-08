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
