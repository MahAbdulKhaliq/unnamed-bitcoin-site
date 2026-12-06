// 5.3: the staleness notice appears on every page only when the data is more than 3 days old, judged in the browser.
import { expect, test, type Page } from '@playwright/test';
import { isStale } from '../../src/lib/staleness.ts';
import { addDays, parseUtcDate } from '../../src/lib/time.ts';

const dataTo = async (page: Page) => parseUtcDate((await page.locator('#stale-notice').getAttribute('data-data-to'))!);

for (const path of ['/', '/power-law/', '/power-law/validation/', '/percentile/']) {
  test(`${path}: no notice up to 3 days after the last close, a notice on the 4th`, async ({ page }) => {
    await page.goto(path);
    const last = await dataTo(page);
    await page.clock.setFixedTime(new Date(`${addDays(last, 3)}T23:59:00Z`));
    await page.reload();
    await expect(page.locator('#stale-notice')).toBeHidden();
    await page.clock.setFixedTime(new Date(`${addDays(last, 4)}T00:01:00Z`));
    await page.reload();
    const notice = page.locator('#stale-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(`Prices end on ${last}`);
  });
}

test('with the real clock the notice matches the data age (absent while the daily update runs)', async ({ page }) => {
  await page.goto('/');
  const stale = isStale(await dataTo(page), new Date());
  await expect(page.locator('#stale-notice')).toBeVisible({ visible: stale });
});
