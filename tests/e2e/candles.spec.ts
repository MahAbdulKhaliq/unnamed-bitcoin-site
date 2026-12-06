// The candle toggle: Bitstamp daily candles in place of the close line, only where a day is at least 3 px wide.
import { readFileSync } from 'node:fs';
import { BITSTAMP_API, corsJson, expect, test, type Page } from './test.ts';
import { open, parseTip, pointOf, tAt, type Handle } from './chart-page.ts';
import { formatPrice } from '../../src/lib/chart/format.ts';

const ohlc = JSON.parse(readFileSync(new URL('../../data/prices/btc-ohlc.json', import.meta.url), 'utf8')) as { rows: [string, number, number, number, number][] };
const last = ohlc.rows.at(-1)!;
const nextDay = new Date(Date.parse(`${last[0]}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const HINT = 'Zoom in to see candles: each day needs at least 3 px.';

const hook = <T>(page: Page, fn: (h: Handle, arg: number[]) => T, arg: number[] = []) =>
  page.evaluate(([src, a]) => new Function('h', 'a', `return (${src})(h, a)`)((window as unknown as { __powerLaw: Handle }).__powerLaw, a) as T, [fn.toString(), arg] as const);
const zoomTo = (page: Page, from: number, to: number) => hook(page, (h, [a, b]) => h.setRange({ x: [a!, b!], y: null }), [from, to]);
const shown = (page: Page) => hook(page, (h) => h.candlesShown());
const png = (page: Page) => hook(page, (h) => h.chart.canvas.toDataURL());

test('the toggle writes c=1, shows the key entry and a hint, and leaves the default view drawn exactly as before', async ({ page }) => {
  await open(page);
  const plain = await png(page);
  const toggle = page.getByLabel('Candles (Bitstamp OHLC)');
  await expect(page.locator('#key-candle')).toBeHidden();
  await toggle.check();
  expect(new URL(page.url()).searchParams.get('c')).toBe('1');
  await expect(page.locator('#candle-hint')).toHaveText(HINT);
  await expect(page.locator('#key-candle')).toBeVisible();
  expect(await shown(page)).toBe(false);
  expect(await png(page)).toBe(plain);
  await toggle.uncheck();
  expect(new URL(page.url()).search).toBe('');
  await expect(page.locator('#candle-hint')).toBeHidden();
  await expect(page.locator('#key-candle')).toBeHidden();

  await open(page, 1280, '/power-law/?c=1');
  await expect(toggle).toBeChecked();
  await expect(page.locator('#candle-hint')).toHaveText(HINT);
});

test('zoomed to six weeks the candles are drawn in the zone colours; two years keeps the line and the hint', async ({ page }) => {
  await open(page, 1280, '/power-law/?c=1');
  await expect(page.locator('#candle-hint')).toHaveText(HINT);
  await zoomTo(page, tAt(last[0]) - 730, tAt(last[0]));
  expect(await shown(page)).toBe(false);
  await expect(page.locator('#candle-hint')).toHaveText(HINT);

  await zoomTo(page, tAt(last[0]) - 42, tAt(last[0]) + 2);
  expect(await shown(page)).toBe(true);
  await expect(page.locator('#candle-hint')).toBeHidden();
  // A down day is a filled body: the pixel at its centre is the day's zone colour.
  const down = ohlc.rows.slice(-40, -2).filter(([, o, , , c]) => c < o * 0.98)[0]!;
  const t = tAt(down[0]);
  const [rgb, zone] = await hook(
    page,
    (h, [t, o, c]) => {
      const k = h.chart.canvas.width / h.chart.canvas.getBoundingClientRect().width;
      const y = (h.chart.scales.y!.getPixelForValue(o!) + h.chart.scales.y!.getPixelForValue(c!)) / 2;
      const px = h.chart.canvas.getContext('2d')!.getImageData(Math.round((Math.round(h.chart.scales.x!.getPixelForValue(t!)) + 0.5) * k), Math.round(y * k), 1, 1).data;
      return [[px[0], px[1], px[2], px[3]], h.colourOn(t!)] as const;
    },
    [t, down[1], down[4]],
  );
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  expect(`#${hex(rgb[0]!)}${hex(rgb[1]!)}${hex(rgb[2]!)}`).toBe(zone);
  expect(rgb[3]).toBe(255);
});

test("the tooltip gives a day's Bitstamp open, high, low and close; today's candle comes from Bitstamp, marked so far", async ({ page }) => {
  await page.clock.setFixedTime(Date.parse(`${nextDay}T22:26:10Z`));
  const today = [nextDay, 43025.1, 46500, 42900.5, 46210] as const;
  await page.route(BITSTAMP_API, (route) =>
    route.fulfill(corsJson({ data: { pair: 'BTC/USD', ohlc: [{ timestamp: String(Date.parse(`${nextDay}T00:00:00Z`) / 1000), open: String(today[1]), high: String(today[2]), low: String(today[3]), close: String(today[4]), volume: '812.5' }] } })),
  );
  await open(page, 1280, '/power-law/?c=1');
  await expect(page.locator('#candle-hint')).toHaveText(HINT);
  await zoomTo(page, tAt(last[0]) - 42, tAt(last[0]) + 3);
  expect(await shown(page)).toBe(true);

  const rowsAt = async (d: string, price: number) => {
    const at = await pointOf(page, tAt(d), price);
    await page.mouse.move(at.x, at.y);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const tip = parseTip(await page.locator('#tt').innerText());
    return Object.fromEntries(tip.rows.map((r) => [r.label, r.raw]));
  };
  const day = ohlc.rows.at(-10)!;
  expect(await rowsAt(day[0], day[4])).toMatchObject({ 'Bitstamp open': formatPrice(day[1]), 'Bitstamp high': formatPrice(day[2]), 'Bitstamp low': formatPrice(day[3]), 'Bitstamp close': formatPrice(day[4]) });
  expect(await rowsAt(nextDay, today[4])).toMatchObject({ 'Bitstamp open': formatPrice(today[1]), 'Bitstamp high (so far)': formatPrice(today[2]), 'Bitstamp low (so far)': formatPrice(today[3]), 'Bitstamp close (so far)': formatPrice(today[4]) });
});

test('with candles drawn, a live close that Bitstamp has no candle for is still drawn as a line', async ({ page }) => {
  await page.route('https://community-api.coinmetrics.io/**', (route) =>
    route.fulfill(corsJson(route.request().url().includes('PriceUSD') ? { data: [{ time: `${nextDay}T00:00:00.000000000Z`, PriceUSD: '30000' }] } : { data: [] })),
  );
  await open(page, 1280, '/power-law/?c=1');
  await expect(page.locator('#candle-hint')).toHaveText(HINT);
  await zoomTo(page, tAt(last[0]) - 42, tAt(last[0]) + 3);
  expect(await shown(page)).toBe(true);
  // Painted pixels in a short column halfway along the segment from the last candle day to the live close.
  const painted = await hook(
    page,
    (h, [t0, p0, t1, p1]) => {
      const k = h.chart.canvas.width / h.chart.canvas.getBoundingClientRect().width;
      const x = (h.chart.scales.x!.getPixelForValue(t0!) + h.chart.scales.x!.getPixelForValue(t1!)) / 2;
      const y = (h.chart.scales.y!.getPixelForValue(p0!) + h.chart.scales.y!.getPixelForValue(p1!)) / 2;
      const px = h.chart.canvas.getContext('2d')!.getImageData(Math.round(x * k), Math.round((y - 4) * k), 1, Math.round(8 * k)).data;
      let n = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i]! > 128) n++;
      return n;
    },
    [tAt(last[0]), JSON.parse(readFileSync(new URL('../../data/prices/btc-usd.json', import.meta.url), 'utf8')).rows.at(-1)[1], tAt(nextDay), 30000],
  );
  expect(painted).toBeGreaterThan(0);
});
