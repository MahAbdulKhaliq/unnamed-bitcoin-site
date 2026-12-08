// Live prices in the browser: closes after the committed data and the latest reference rate, from a routed Coin Metrics.
import { readFileSync } from 'node:fs';
import { corsJson, expect, LIVE_API, test, type Page } from './test.ts';
import { datasets, open, parseTip, pointOf, tAt, type Handle } from './chart-page.ts';
import { tAtMs } from '../../src/lib/live.ts';
import { statusText } from '../../src/modules/power-law/ui/live.ts';
import { formatPrice } from '../../src/lib/chart/format.ts';

// Live times follow the reader's zone (local by default); pin it to UTC so the expected times are fixed.
test.use({ timezoneId: 'UTC' });

const prices = JSON.parse(readFileSync(new URL('../../data/prices/btc-usd.json', import.meta.url), 'utf8')) as { rows: [string, number][]; fetchedAt: string };
const site = { lastDate: prices.rows.at(-1)![0], fetchedAt: prices.fetchedAt };
const nextDay = new Date(Date.parse(`${site.lastDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const NOW = Date.parse(`${nextDay}T22:26:10Z`);
const RATE = { at: Date.parse(`${nextDay}T22:25:00Z`), price: 46250.7 };
const CLOSE: [string, number] = [nextDay, 46100];

/** Routes Coin Metrics: `closes` and `rate` answer their own request; null fails it with a 500. Returns a request counter. */
async function serve(page: Page, closes: [string, number][] | null, rate: typeof RATE | null) {
  const seen = { closes: 0, rate: 0 };
  await page.route(LIVE_API, (route) => {
    const isRate = route.request().url().includes('ReferenceRateUSD');
    seen[isRate ? 'rate' : 'closes']++;
    const body = isRate ? rate && { data: [{ time: new Date(rate.at).toISOString(), ReferenceRateUSD: String(rate.price) }] } : closes && { data: closes.map(([d, v]) => ({ time: `${d}T00:00:00.000000000Z`, PriceUSD: String(v) })) };
    return route.fulfill(body ? corsJson(body) : corsJson({ error: 'down' }, 500));
  });
  return seen;
}

const tip = async (page: Page, x: number, y: number) => {
  await page.mouse.move(x, y);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(page.locator('#tt')).toBeVisible();
  return parseTip(await page.locator('#tt').innerText());
};

test('a newer close joins the price line and the live price is a point after it, each in the tooltip and the status line', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await serve(page, [CLOSE], RATE);
  await open(page);
  const status = page.locator('#live-status');
  await expect(status).toHaveText(statusText({ closes: [CLOSE], rate: RATE, checkedAt: NOW, ok: true, closesOk: true }, site));
  await expect(status).toContainText(`Live price ${formatPrice(RATE.price)}`);
  await expect(page.locator('.legend')).toContainText('Live price');
  // The top bar shows it beside the last close, with its UTC time.
  const bar = page.locator('#site-live');
  await expect(bar).toBeVisible();
  await expect(bar).toContainText(formatPrice(RATE.price));
  await expect(bar.locator('time')).toHaveText(`${new Date(RATE.at).toISOString().slice(11, 16)} UTC`);

  const sets = await datasets(page);
  const price = sets.find((d) => d.label === 'BTC price')!.data;
  expect(price.at(-1)).toEqual([tAt(nextDay), CLOSE[1]]);
  expect(price.at(-2)![0]).toBe(tAt(site.lastDate));
  const live = sets.find((d) => d.label === 'Live price')!;
  expect(live.data).toEqual([[tAt(nextDay), CLOSE[1]], [tAtMs(RATE.at), RATE.price]]);
  expect(live.dash).toEqual([2, 3]);

  // Zoomed to the last weeks so the new day and the live point are far apart in pixels.
  await page.evaluate(([a, b]) => (window as unknown as { __powerLaw: Handle }).__powerLaw.setRange({ x: [a, b], y: null }), [tAt(site.lastDate) - 20, tAt(nextDay) + 4] as const);
  const atLive = await pointOf(page, tAtMs(RATE.at), RATE.price);
  const t1 = await tip(page, atLive.x, atLive.y);
  const byLabel = Object.fromEntries(t1.rows.map((r) => [r.label, r.raw]));
  expect(byLabel['Live price']).toBe(formatPrice(RATE.price));
  expect(byLabel['BTC price']).toBe(formatPrice(CLOSE[1]));

  const atClose = await pointOf(page, tAt(site.lastDate), prices.rows.at(-1)![1]);
  const t0 = await tip(page, atClose.x, atClose.y);
  expect(t0.rows.find((r) => r.label === 'BTC price')!.raw).toBe(formatPrice(prices.rows.at(-1)![1]));
  expect(t0.rows.some((r) => r.label === 'Live price')).toBe(false);
});

test('every page shows the live price in the top bar, from one check of the feed', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const seen = await serve(page, [CLOSE], RATE);
  for (const path of ['/', '/power-law/validation/', '/about/', '/power-law/']) {
    await page.goto(path);
    const bar = page.locator('#site-live');
    await expect(bar, path).toBeVisible();
    await expect(bar.locator('b'), path).toHaveText(formatPrice(RATE.price));
  }
  // The power-law page draws the price too, but shares the top bar's check rather than starting its own.
  await expect(page.locator('#live-status')).toContainText(`Live price ${formatPrice(RATE.price)}`);
  expect(seen.rate).toBe(4);
});

test('with no newer close the live point follows the committed data, and the status says so', async ({ page }) => {
  const now = Date.parse(`${nextDay}T05:00:30Z`);
  const rate = { at: Date.parse(`${nextDay}T05:00:00Z`), price: 41000 };
  await page.clock.setFixedTime(now);
  await serve(page, [], rate);
  await open(page);
  await expect(page.locator('#live-status')).toHaveText(statusText({ closes: [], rate, checkedAt: now, ok: true, closesOk: true }, site));
  await expect(page.locator('#live-status')).toContainText('There is no newer close yet.');
  const sets = await datasets(page);
  expect(sets.find((d) => d.label === 'BTC price')!.data.at(-1)![0]).toBe(tAt(site.lastDate));
  expect(sets.find((d) => d.label === 'Live price')!.data[1]).toEqual([tAtMs(rate.at), 41000]);
});

test('when Coin Metrics fails the chart keeps the committed data and the status line says the live price is unavailable', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await serve(page, null, null);
  await open(page);
  await expect(page.locator('#live-status')).toHaveText(statusText({ closes: [], rate: null, checkedAt: NOW, ok: false, closesOk: false }, site));
  await expect(page.locator('#live-status')).toContainText('Live price unavailable');
  const sets = await datasets(page);
  expect(sets.some((d) => d.label === 'Live price')).toBe(false);
  expect(sets.find((d) => d.label === 'BTC price')!.data.length).toBe(prices.rows.length);
});

test('no requests while the tab is hidden; one check on return, then one a minute', async ({ page }) => {
  // The page's visibility, driven from the test.
  await page.addInitScript(() => {
    let state: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', { get: () => state, configurable: true });
    (window as unknown as { setVisible: (v: boolean) => void }).setVisible = (v) => {
      state = v ? 'visible' : 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  await page.clock.install({ time: NOW });
  const seen = await serve(page, [], RATE);
  await open(page);
  await expect.poll(() => seen.rate).toBe(1);
  await page.clock.runFor(60_000);
  await expect.poll(() => seen.rate).toBe(2);

  await page.evaluate(() => (window as unknown as { setVisible: (v: boolean) => void }).setVisible(false));
  await page.clock.runFor(10 * 60_000);
  await page.waitForTimeout(300);
  expect(seen).toEqual({ closes: 2, rate: 2 });

  await page.evaluate(() => (window as unknown as { setVisible: (v: boolean) => void }).setVisible(true));
  await expect.poll(() => seen.rate).toBe(3);
  // The next check is scheduled when this one finishes: let it finish before moving the clock on.
  await expect.poll(() => seen.closes).toBe(3);
  await page.waitForTimeout(300);
  await page.clock.runFor(60_000);
  await expect.poll(() => seen.rate).toBe(4);
  expect(seen.closes).toBe(4);
});

test('a later check whose closes request fails keeps the close fetched earlier and says newer closes were not checked', async ({ page }) => {
  await page.clock.install({ time: NOW });
  let closesCalls = 0;
  await page.route(LIVE_API, (route) => {
    if (route.request().url().includes('ReferenceRateUSD')) return route.fulfill(corsJson({ data: [{ time: new Date(RATE.at).toISOString(), ReferenceRateUSD: String(RATE.price) }] }));
    return route.fulfill(closesCalls++ === 0 ? corsJson({ data: [{ time: `${CLOSE[0]}T00:00:00.000000000Z`, PriceUSD: String(CLOSE[1]) }] }) : corsJson({ error: 'down' }, 500));
  });
  await open(page);
  await expect(page.locator('#live-status')).toContainText('fetched live');
  await page.clock.runFor(60_000);
  await expect.poll(() => closesCalls).toBe(2);
  await expect(page.locator('#live-status')).toContainText('The check for newer closes failed.');
  await expect(page.locator('#live-status')).toContainText('fetched live');
  const price = (await datasets(page)).find((d) => d.label === 'BTC price')!.data;
  expect(price.at(-1)).toEqual([tAt(nextDay), CLOSE[1]]);
});

/** Serves the rates one check after another (the last one repeats), with no newer closes. */
async function serveRates(page: Page, rates: number[]) {
  let n = 0;
  await page.route(LIVE_API, (route) => {
    if (!route.request().url().includes('ReferenceRateUSD')) return route.fulfill(corsJson({ data: [] }));
    const price = rates[Math.min(n++, rates.length - 1)]!;
    return route.fulfill(corsJson({ data: [{ time: new Date(RATE.at).toISOString(), ReferenceRateUSD: String(price) }] }));
  });
  return () => n;
}

test.describe('with animations on', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('the live price flashes green when it rises and red when it falls, and not on the first price', async ({ page }) => {
    await page.clock.install({ time: NOW });
    const checks = await serveRates(page, [46000, 46500, 46200]);
    await open(page);
    const price = page.locator('[data-live-price]');
    await expect(price).toHaveText(formatPrice(46000));
    expect(await price.getAttribute('data-trend')).toBeNull();
    await page.clock.runFor(60_000);
    await expect.poll(checks).toBe(2);
    await expect(price).toHaveAttribute('data-trend', 'up');
    await expect(price).toHaveText(formatPrice(46500));
    await page.clock.runFor(60_000);
    await expect.poll(checks).toBe(3);
    await expect(price).toHaveAttribute('data-trend', 'down');
    // Mid-flash it is red (the candle colour for a fall), and it settles back to its own colour with no trend.
    const down = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-down').trim());
    const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
    const mid = await price.evaluate((el) => {
      const flash = el.getAnimations().find((a) => (a.effect as KeyframeEffect).getKeyframes().some((k) => 'color' in k))!;
      flash.pause();
      flash.currentTime = 200;
      const color = getComputedStyle(el).color;
      flash.play();
      return color;
    });
    expect(mid).toBe(rgb(down));
    await expect(price).not.toHaveAttribute('data-trend', /./, { timeout: 4000 });
    expect(await price.evaluate((el) => getComputedStyle(el).color)).not.toBe(rgb(down));
  });
});

test('with animations off a new live price does not flash', async ({ page }) => {
  await page.clock.install({ time: NOW });
  const checks = await serveRates(page, [46000, 46500]);
  await open(page);
  await page.clock.runFor(60_000);
  await expect.poll(checks).toBe(2);
  const price = page.locator('[data-live-price]');
  await expect(price).toHaveText(formatPrice(46500));
  expect(await price.getAttribute('data-trend')).toBeNull();
});

test('the home summary ranks the live price, and reads the same as the power-law page', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  // Well below the last close, so the ranking moves away from the build's.
  const rate = { at: RATE.at, price: prices.rows.at(-1)![1] * 0.8 };
  await serve(page, [], rate);
  await page.goto('/power-law/');
  const share = page.locator('#standing-headline [data-share]');
  await expect(page.locator('[data-standing-detail]')).toContainText('live price');
  const expected = await share.innerText();
  await page.goto('/');
  const panel = page.locator('[data-home-summary]');
  // The share the build wrote, before any live check.
  const built = (await (await page.request.get('/')).text()).match(/data-count="([^"]+)"/)![1];
  await expect(panel.locator('[data-home-share]')).toHaveText(expected);
  expect(expected).not.toBe(built);
  await expect(panel.locator('[data-home-when]')).toHaveText(`Live price, ${new Date(rate.at).toISOString().slice(11, 16)} UTC`);
  await expect(panel.locator('[data-home-price-label]')).toHaveText('Live price');
  await expect(panel.locator('[data-home-price]')).toHaveText(formatPrice(rate.price));
});
