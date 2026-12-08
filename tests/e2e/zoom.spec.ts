// Zoom and pan on the power-law chart: each gesture with the real mouse (or CDP touch), and what the chart shows after.
import { expect, test, type Page } from './test.ts';
import { X_MAX, X_MIN, yearTicks } from '../../src/lib/chart/yearTicks.ts';
import { dateOf } from '../../src/lib/time.ts';
import { open, pointOf, tAt, type Handle } from './chart-page.ts';

/** Runs fn in the page against the chart hook (fn must be self-contained: it is sent as source). */
const hook = <T>(page: Page, fn: (h: Handle) => T) => page.evaluate(`(${fn.toString()})(window.__powerLaw)`) as Promise<T>;
const range = (page: Page) => page.evaluate(() => (window as unknown as { __powerLaw: Handle }).__powerLaw.range());
const setRange = (page: Page, r: { x: [number, number]; y: [number, number] | null } | null) =>
  page.evaluate((r) => (window as unknown as { __powerLaw: Handle }).__powerLaw.setRange(r), r);
const logWidth = ([a, b]: [number, number]) => Math.log(b) - Math.log(a);

/** Ticks inside the range, labels inside the plot and clear of each other. */
async function readable(page: Page) {
  const { ticks, x, labels, area } = await page.evaluate(() => {
    const h = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    return { ticks: h.chart.scales.x!.ticks.map((t) => t.value), x: h.range().x, labels: h.labels(), area: h.chart.chartArea };
  });
  expect(ticks.length).toBeGreaterThanOrEqual(3);
  for (const t of ticks) expect(t >= x[0] - 1e-6 && t <= x[1] + 1e-6).toBe(true);
  for (const l of labels) expect(l.x >= area.left && l.x + l.w <= area.right && l.y >= area.top && l.y + l.h <= area.bottom).toBe(true);
  for (let i = 0; i < labels.length; i++)
    for (let j = i + 1; j < labels.length; j++) {
      const [a, b] = [labels[i]!, labels[j]!];
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    }
  return ticks;
}

test.describe('zoom at 1280 px', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
  });

  test('a range shows 1 January ticks inside it, smooth lines across it, and Reset zoom brings back the default view', async ({ page }) => {
    await expect(page.locator('#zoom-reset')).toBeHidden();
    await setRange(page, { x: [tAt('2019-06-01'), tAt('2024-06-01')], y: null });
    const ticks = await readable(page);
    expect(ticks.map((t) => dateOf(t))).toEqual(['2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01', '2024-01-01']);
    // The lines are resampled across the zoomed span: their first and last samples sit inside it.
    const fair = await hook(page, (h) => h.chart.data.datasets.find((d) => d.label === 'Fair price')!.data.map((p) => p.x));
    expect(fair[0]!).toBeGreaterThan(tAt('2019-06-01'));
    expect(fair.at(-1)!).toBeLessThan(tAt('2024-06-01'));
    expect(fair.length).toBe(400);
    // The price axis fits what is visible: every close in the span is on screen.
    const [lo, hi] = (await range(page)).y;
    const visible = await hook(page, (h) => h.chart.data.datasets[0]!.data.filter((p) => p.x >= h.range().x[0] && p.x <= h.range().x[1]).map((p) => p.y));
    expect(lo).toBeLessThanOrEqual(Math.min(...visible));
    expect(hi).toBeGreaterThanOrEqual(Math.max(...visible));
    await expect(page.locator('#zoom-reset')).toBeVisible();
    await page.locator('#zoom-reset').click();
    expect((await range(page)).x).toEqual([X_MIN, X_MAX]);
    await expect(page.locator('#zoom-reset')).toBeHidden();
    expect(await hook(page, (h) => h.chart.scales.x!.ticks.length)).toBe(yearTicks(await hook(page, (h) => h.chart.width)).length);
  });

  test('dragging a box zooms to it on both axes; a double-click resets', async ({ page }) => {
    const from = await pointOf(page, tAt('2017-01-01'), 1e5);
    const to = await pointOf(page, tAt('2022-01-01'), 1e3);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2);
    await page.mouse.move(to.x, to.y);
    await page.mouse.up();
    const r = await range(page);
    expect(Math.abs(r.x[0] - tAt('2017-01-01'))).toBeLessThan(5);
    expect(Math.abs(r.x[1] - tAt('2022-01-01'))).toBeLessThan(5);
    expect(r.y[0] / 1e3).toBeCloseTo(1, 1);
    expect(r.y[1] / 1e5).toBeCloseTo(1, 1);
    await readable(page);
    const mid = await pointOf(page, tAt('2019-06-01'), 1e4);
    await page.mouse.dblclick(mid.x, mid.y);
    expect((await range(page)).x).toEqual([X_MIN, X_MAX]);
    expect(await hook(page, (h) => h.zoomed())).toBe(false);
  });

  test('a flat box zooms time only and fits the price axis; a click is not a zoom', async ({ page }) => {
    const p = await pointOf(page, tAt('2015-01-01'), 1e3);
    await page.mouse.click(p.x, p.y);
    expect(await hook(page, (h) => h.zoomed())).toBe(false);
    const q = await pointOf(page, tAt('2020-01-01'), 1e3);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(q.x, q.y + 3);
    await page.mouse.up();
    const r = await range(page);
    expect(Math.abs(r.x[0] - tAt('2015-01-01'))).toBeLessThan(5);
    expect(Math.abs(r.x[1] - tAt('2020-01-01'))).toBeLessThan(5);
    // Fitted, not the 3 px the box spanned.
    expect(r.y[1] / r.y[0]).toBeGreaterThan(10);
  });

  test('Ctrl + wheel zooms at the cursor; a bare wheel scrolls the page and leaves the chart alone', async ({ page }) => {
    const p = await pointOf(page, tAt('2020-01-01'), 1e4);
    await page.mouse.move(p.x, p.y);
    const before = await range(page);
    const scrolled = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrolled);
    expect(await hook(page, (h) => h.zoomed())).toBe(false);

    const q = await pointOf(page, tAt('2020-01-01'), 1e4);
    await page.mouse.move(q.x, q.y);
    // The day under the cursor's whole pixel, before and after: the zoom keeps it there.
    const dayUnder = (dx = 0) =>
      page.evaluate((x) => {
        const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
        return chart.scales.x!.getValueForPixel(x - chart.canvas.getBoundingClientRect().left);
      }, q.x + dx);
    const underBefore = await dayUnder();
    expect(Math.abs(underBefore - tAt('2020-01-01'))).toBeLessThan(10);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -300);
    await page.keyboard.up('Control');
    const after = await range(page);
    expect(logWidth(after.x)).toBeLessThan(logWidth(before.x) * 0.8);
    // Within a pixel: the wheel event reports the cursor at a whole pixel, and both the test's cursor and the canvas origin can sit between pixels.
    const onePixel = ((await dayUnder(1)) - (await dayUnder(-1))) / 2;
    expect(Math.abs((await dayUnder()) - underBefore)).toBeLessThanOrEqual(onePixel);
  });

  test('a middle-button drag pans and keeps the zoom width', async ({ page }) => {
    await setRange(page, { x: [tAt('2018-01-01'), tAt('2022-01-01')], y: [1e3, 1e5] });
    const before = await range(page);
    const p = await pointOf(page, tAt('2020-01-01'), 1e4);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(p.x + 150, p.y - 60, { steps: 5 });
    await page.mouse.up({ button: 'middle' });
    const after = await range(page);
    expect(after.x[0]).toBeLessThan(before.x[0]);
    expect(after.y[0]).toBeLessThan(before.y[0]);
    expect(logWidth(after.x)).toBeCloseTo(logWidth(before.x), 6);
    expect(logWidth(after.y)).toBeCloseTo(logWidth(before.y), 6);
  });

  test('the zoom holds through a preset change and redraws the lines for it', async ({ page }) => {
    await setRange(page, { x: [tAt('2020-01-01'), tAt('2026-01-01')], y: null });
    await page.locator('select[name=preset]').selectOption('prototype');
    const r = await range(page);
    expect(Math.abs(r.x[0] - tAt('2020-01-01'))).toBeLessThan(1);
    await readable(page);
  });
});

test.describe('zoom on a phone', () => {
  test.use({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true });

  test('two fingers pinch to zoom and pan; labels stay readable', async ({ page }) => {
    await open(page, 375);
    const c = await pointOf(page, tAt('2020-01-01'), 1e4);
    const before = await range(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', d: number, dy = 0) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: c.x - d, y: c.y + dy, id: 1 }, { x: c.x + d, y: c.y + dy, id: 2 }],
      });
    await touch('touchStart', 20);
    for (const d of [30, 45, 60, 80]) await touch('touchMove', d);
    await touch('touchMove', 80, 30);
    await touch('touchEnd', 0);
    const after = await range(page);
    expect(logWidth(after.x)).toBeLessThan(logWidth(before.x) / 2);
    expect(await page.locator('#zoom-reset').isVisible()).toBe(true);
    await readable(page);
  });
});
