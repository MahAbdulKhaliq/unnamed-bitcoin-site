// 4.6: every page fits a 375 px screen and has no axe violations, in light and dark.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './test.ts';

const PAGES = ['/', '/power-law/', '/power-law/validation/', '/about/', '/power-law/?u=1&topC=-20'];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });
    for (const path of PAGES) {
      test(`${path}: no axe violations`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      });

      test(`${path}: no axe violations with the staleness notice showing`, async ({ page }) => {
        await page.goto(path);
        const last = (await page.locator('#stale-notice').getAttribute('data-data-to'))!;
        await page.clock.setFixedTime(new Date(Date.parse(`${last}T00:00:00Z`) + 10 * 86_400_000));
        await page.reload();
        await expect(page.locator('#stale-notice')).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      });
    }
  });
}

test.describe('375 px', () => {
  test.use({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true });
  for (const path of PAGES) {
    test(`${path}: no horizontal overflow`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      // Compare with the configured width, not innerWidth: with isMobile the layout viewport widens to fit overflowing content.
      const width = page.viewportSize()!.width;
      const { scrollWidth, wide } = await page.evaluate((width) => ({
        scrollWidth: document.documentElement.scrollWidth,
        // Tables and the section index scroll inside their own strip; anything else wider than the screen is overflow.
        wide: [...document.querySelectorAll('body *')].filter((e) => !e.closest('.table-wrap, .sec-index ol') && e.getBoundingClientRect().right > width + 0.5).map((e) => e.textContent?.trim().slice(0, 20) || e.tagName),
      }), width);
      expect(scrollWidth).toBeLessThanOrEqual(width);
      expect(wide).toEqual([]);
    });
  }
});
