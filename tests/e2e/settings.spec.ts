// The settings behind the gear: theme (System, Light, Dark), animations, and the time zone for live times.
import { corsJson, expect, LIVE_API, test, type Page } from './test.ts';
import { PALETTES } from '../../src/lib/chart/theme.ts';
import { formatClock } from '../../src/lib/settings.ts';
import { formatPrice } from '../../src/lib/chart/format.ts';
import type { Handle } from './chart-page.ts';

const html = (page: Page) => page.locator('html');
const gear = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Settings' });

test('the gear opens the settings at the top right of every page, and Esc or a click outside closes them', async ({ page }) => {
  for (const path of ['/', '/power-law/', '/power-law/validation/', '/about/']) {
    await page.goto(path);
    const box = (await gear(page).boundingBox())!;
    expect(box.x + box.width, path).toBeGreaterThan(page.viewportSize()!.width - 40);
    expect(box.y, path).toBeLessThan(20);
  }
  await gear(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(gear(page)).toHaveAttribute('aria-expanded', 'true');
  // It sits under the gear, inside the window.
  const [g, p] = [(await gear(page).boundingBox())!, (await panel(page).boundingBox())!];
  expect(p.y).toBeGreaterThanOrEqual(g.y + g.height);
  expect(p.x + p.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
  await gear(page).click();
  await page.mouse.click(200, 400);
  await expect(panel(page)).toBeHidden();
});

test('the theme defaults to the device, a choice persists across pages and reloads, and System follows the device live', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-scheme', 'dark');
  await gear(page).click();
  await expect(panel(page).getByRole('radio', { name: 'System' })).toBeChecked();
  await panel(page).getByText('Light', { exact: true }).click();
  await expect(html(page)).toHaveAttribute('data-scheme', 'light');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 244, 238)');
  await page.goto('/power-law/');
  await expect(html(page)).toHaveAttribute('data-scheme', 'light');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-scheme', 'light');
  // Back to System: the page follows the device as it changes.
  await gear(page).click();
  await panel(page).getByText('System', { exact: true }).click();
  await expect(html(page)).toHaveAttribute('data-scheme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-scheme', 'light');
});

test('the scheme is set before the page is parsed, so nothing flashes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ubs.settings', JSON.stringify({ theme: 'light' })));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') (window as unknown as { seen: string }).seen = document.documentElement.dataset.scheme ?? '';
    });
  });
  await page.goto('/');
  expect(await page.evaluate(() => (window as unknown as { seen: string }).seen)).toBe('light');
});

test('a theme switch repaints the chart: axes and series take the new scheme, and the zoom stays', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/power-law/');
  const hook = <T>(fn: (h: Handle) => T) => page.evaluate(`(${fn.toString()})(window.__powerLaw)`) as Promise<T>;
  await page.waitForFunction(() => 'zoomed' in ((window as unknown as { __powerLaw?: object }).__powerLaw ?? {}));
  await hook((h) => h.setRange({ x: [3000, 4000], y: null }));
  const look = () => hook((h) => ({ tick: h.chart.options.scales.x!.ticks.color, top: h.chart.data.datasets.find((d) => d.label === 'Top line')!.borderColor, zoomed: h.zoomed() }));
  const dark = await look();
  expect(dark.top).toBe(PALETTES.dark.top);
  await gear(page).click();
  await panel(page).getByText('Light', { exact: true }).click();
  await expect.poll(async () => (await look()).top).toBe(PALETTES.light.top);
  const light = await look();
  expect(light.tick).not.toBe(dark.tick);
  expect(light.zoomed).toBe(true);
  // The legend's static keys follow the scheme too.
  const chip = await page.locator('.pl-lede span').first().evaluate((s) => getComputedStyle(s).color);
  expect(chip).toBe('rgb(194, 65, 12)');
});

test('animations off sets data-motion=off and persists; the default follows reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-motion', 'off');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-motion', 'on');
  await gear(page).click();
  const sw = panel(page).getByRole('switch', { name: /Animations/ });
  await expect(sw).toBeChecked();
  await sw.click();
  await expect(html(page)).toHaveAttribute('data-motion', 'off');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-motion', 'off');
  // Nothing moves: transitions are off on the panel itself.
  expect(await page.locator('#site-settings').evaluate((p) => getComputedStyle(p).transitionDuration.split(',').every((d) => parseFloat(d) === 0))).toBe(true);
});

test('changing only the theme does not pin Animations: the default keeps following reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await gear(page).click();
  await panel(page).getByText('Light', { exact: true }).click();
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('ubs.settings')))!)).toEqual({ theme: 'light', zone: 'local' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(html(page)).toHaveAttribute('data-motion', 'off');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-motion', 'off');
  // Once the reader sets it, it holds.
  await gear(page).click();
  await panel(page).getByRole('switch', { name: /Animations/ }).click();
  await expect(html(page)).toHaveAttribute('data-motion', 'on');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-motion', 'on');
});

test('the settings dialog takes focus when it opens, and gives it back to the gear on Esc', async ({ page }) => {
  await page.goto('/');
  await gear(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page).getByRole('radio', { name: 'System' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(html(page)).toHaveAttribute('data-scheme', 'light');
  await page.keyboard.press('Escape');
  await expect(gear(page)).toBeFocused();
});

test('the browser bar colour follows the chosen theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('ubs.settings', JSON.stringify({ theme: 'light' })));
  await page.goto('/');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#fbfaf5');
});

test('chart labels on the canvas pick an ink that reads on their fill, in both schemes', async ({ page }) => {
  const { inkOn, luminance } = await import('../../src/lib/chart/theme.ts');
  const ratio = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
    return (x + 0.05) / (y + 0.05);
  };
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/power-law/');
    await page.waitForFunction(() => 'tags' in ((window as unknown as { __powerLaw?: object }).__powerLaw ?? {}));
    await page.evaluate(() => (window as unknown as { __powerLaw: Handle }).__powerLaw.setRange({ x: [3000, 4000], y: null }));
    const fills = await page.evaluate(() => (window as unknown as { __powerLaw: { tags(): { color: string }[] } }).__powerLaw.tags().map((t) => t.color));
    const muted = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--muted').trim());
    for (const fill of [...fills, muted]) expect(ratio(inkOn(fill), fill), `${scheme} ${fill}`).toBeGreaterThanOrEqual(4.5);
  }
});

test.describe('time zone', () => {
  test.use({ timezoneId: 'America/Toronto' });
  const RATE = { at: Date.parse('2026-12-08T03:05:00Z'), price: 46250.7 };

  test('live times default to the local zone, and a chosen zone rewrites them in place', async ({ page }) => {
    await page.route(LIVE_API, (route) =>
      route.fulfill(route.request().url().includes('ReferenceRateUSD') ? corsJson({ data: [{ time: new Date(RATE.at).toISOString(), ReferenceRateUSD: String(RATE.price) }] }) : corsJson({ data: [] })),
    );
    await page.goto('/power-law/');
    const time = page.locator('#site-live time');
    await expect(time).toHaveText('22:05 EST');
    await expect(page.locator('#live-status')).toContainText(`at ${formatClock(RATE.at, 'America/Toronto')}`);
    await gear(page).click();
    const zone = panel(page).getByRole('combobox', { name: /Time zone/ });
    await expect(zone.locator('option').first()).toHaveText('Local (America/Toronto)');
    expect(await zone.locator('option').count()).toBeGreaterThan(100);
    await zone.selectOption('UTC');
    await expect(time).toHaveText('03:05 UTC');
    await expect(page.locator('#live-status')).toContainText('at Dec 8, 03:05 UTC');
    await zone.selectOption('Asia/Tokyo');
    await expect(time).toHaveText('12:05 GMT+9');
    await page.reload();
    await expect(time).toHaveText('12:05 GMT+9');
  });

  test('on a 375 px phone with a live price, the gear stays on the first row', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 760 });
    await page.route(LIVE_API, (route) =>
      route.fulfill(route.request().url().includes('ReferenceRateUSD') ? corsJson({ data: [{ time: new Date(RATE.at).toISOString(), ReferenceRateUSD: String(RATE.price) }] }) : corsJson({ data: [] })),
    );
    await page.goto('/power-law/');
    await expect(page.locator('#site-live')).toBeVisible();
    const [g, name] = [(await gear(page).boundingBox())!, (await page.locator('.site-name').boundingBox())!];
    expect(Math.abs(g.y + g.height / 2 - (name.y + name.height / 2))).toBeLessThan(6);
    expect(g.x + g.width).toBeLessThanOrEqual(375);
  });
  test('phones show the live price and the last close together in the bar, labelled down to 360 px', async ({ page }) => {
    await page.route(LIVE_API, (route) =>
      route.fulfill(route.request().url().includes('ReferenceRateUSD') ? corsJson({ data: [{ time: new Date(RATE.at).toISOString(), ReferenceRateUSD: String(RATE.price) }] }) : corsJson({ data: [] })),
    );
    for (const width of [414, 375, 320]) {
      await page.setViewportSize({ width, height: 760 });
      await page.goto('/power-law/');
      const [live, close] = [page.locator('#site-live'), page.locator('.site-close')];
      await expect(live).toBeVisible();
      await expect(close).toBeVisible();
      await expect(live.locator('b')).toHaveText(formatPrice(RATE.price));
      // The live price sits above the close, and the bar stays one row.
      expect((await live.boundingBox())!.y).toBeLessThan((await close.boundingBox())!.y);
      expect((await page.locator('.site-header').boundingBox())!.height, `${width}px`).toBeLessThan(60);
      if (width > 360) {
        await expect(live).toContainText('live');
        await expect(close).toContainText('close');
      }
    }
  });

  test('a stored zone the browser does not know falls back to local, with no error', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('ubs.settings', '{"zone":"Mars/Base","theme":"blue"}'));
    await page.goto('/');
    await gear(page).click();
    await expect(panel(page).getByRole('combobox', { name: /Time zone/ })).toHaveValue('local');
    await expect(panel(page).getByRole('radio', { name: 'System' })).toBeChecked();
    expect(errors).toEqual([]);
  });
});


test('at 320 px the panel fits the window and the header keeps the gear on its first row', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/power-law/');
  const g = (await gear(page).boundingBox())!;
  expect(g.y).toBeLessThan(20);
  expect(g.x + g.width).toBeGreaterThan(280);
  // The menu button (2026-12-08) sits at the left end of the same row, before the name.
  const [m, name] = [(await page.locator('#menu-toggle').boundingBox())!, (await page.locator('.site-name').boundingBox())!];
  expect(m.x).toBeGreaterThanOrEqual(0);
  expect(m.x + m.width).toBeLessThanOrEqual(name.x);
  expect(Math.abs(m.y - g.y)).toBeLessThan(6);
  await gear(page).click();
  const p = (await panel(page).boundingBox())!;
  expect(p.x).toBeGreaterThanOrEqual(0);
  expect(p.x + p.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
