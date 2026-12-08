// The candle toggle: Bitstamp candles in place of the close line, daily or weekly where at least 3 px wide and monthly
// otherwise (the default view included); green when the close is at or above the open, red below it.
import { readFileSync } from 'node:fs';
import { BITSTAMP_API, corsJson, expect, test, type Page } from './test.ts';
import { open, parseTip, pointOf, tAt, type Handle } from './chart-page.ts';
import { formatPrice } from '../../src/lib/chart/format.ts';
import { COLORS } from '../../src/lib/chart/theme.ts';
import { aggregate } from '../../src/modules/power-law/ui/candles.ts';

// Candle colours are checked against the dark palette (COLORS); the light one is checked in settings.spec.
test.use({ colorScheme: 'dark' });

const ohlc = JSON.parse(readFileSync(new URL('../../data/prices/btc-ohlc.json', import.meta.url), 'utf8')) as { rows: [string, number, number, number, number][] };
const last = ohlc.rows.at(-1)!;
const nextDay = new Date(Date.parse(`${last[0]}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const HINT = 'Monthly candles at this zoom; zoom in further for daily ones.';

const hook = <T>(page: Page, fn: (h: Handle, arg: number[]) => T, arg: number[] = []) =>
  page.evaluate(([src, a]) => new Function('h', 'a', `return (${src})(h, a)`)((window as unknown as { __powerLaw: Handle }).__powerLaw, a) as T, [fn.toString(), arg] as const);
const zoomTo = (page: Page, from: number, to: number) => hook(page, (h, [a, b]) => h.setRange({ x: [a!, b!], y: null }), [from, to]);
const shown = (page: Page) => hook(page, (h) => h.candlesShown());
const png = (page: Page) => hook(page, (h) => h.chart.canvas.toDataURL());

test('the toggle writes c=1 and draws monthly candles in the default view; switching it off restores the chart exactly', async ({ page }) => {
  await open(page);
  const plain = await png(page);
  const toggle = page.getByLabel('Candles', { exact: true });
  await expect(page.locator('#key-candle')).toBeHidden();
  await toggle.check();
  expect(new URL(page.url()).searchParams.get('c')).toBe('1');
  await expect(page.locator('#candle-hint')).toHaveText(HINT);
  await expect(page.locator('#key-candle')).toBeVisible();
  await expect.poll(() => hook(page, (h) => h.candlePeriod())).toBe('month');
  expect(await png(page)).not.toBe(plain);
  // An early month is wide on the log axis: its body is solid in its direction's colour.
  const months = aggregate(ohlc.rows.map(([d, o, h, l, c]) => ({ t: tAt(d), o, h, l, c, partial: false })), 'month');
  const big = months.find((m) => m.t >= tAt('2013-01-01') && Math.abs(Math.log(m.c / m.o)) > 0.3)!;
  expect(await bodyColour(page, big.t, big.days, big.o, big.c)).toEqual({ hex: big.c >= big.o ? COLORS.up : COLORS.down, alpha: 255 });
  await toggle.uncheck();
  expect(new URL(page.url()).search).toBe('');
  await expect(page.locator('#candle-hint')).toBeHidden();
  await expect(page.locator('#key-candle')).toBeHidden();
  expect(await shown(page)).toBe(false);
  expect(await png(page)).toBe(plain);

  await open(page, 1280, '/power-law/?c=1');
  await expect(toggle).toBeChecked();
  await expect(page.locator('#candle-hint')).toHaveText(HINT);
});

test('the reader can pick daily, weekly or monthly candles at any zoom, kept in the link', async ({ page }) => {
  await open(page);
  const size = page.getByLabel('Candle size');
  await expect(size).toBeDisabled();
  await page.getByLabel('Candles', { exact: true }).check();
  await expect(size).toBeEnabled();
  await expect(size).toHaveValue('auto');
  await expect(page.locator('#candle-hint')).toHaveText(HINT);

  // Daily in the default view: every day drawn, however narrow, and no hint about the zoom.
  await size.selectOption('day');
  expect(new URL(page.url()).searchParams.get('cs')).toBe('day');
  await expect.poll(() => hook(page, (h) => h.candlePeriod())).toBe('day');
  await expect(page.locator('#candle-hint')).toBeHidden();

  // Monthly stays monthly when zoomed in to six weeks, where the fitted size would be daily.
  await size.selectOption('month');
  await zoomTo(page, tAt(last[0]) - 42, tAt(last[0]) + 2);
  await expect.poll(() => hook(page, (h) => h.candlePeriod())).toBe('month');
  await expect(page.locator('#candle-hint')).toBeHidden();

  await open(page, 1280, '/power-law/?c=1&cs=week');
  await expect(size).toHaveValue('week');
  await expect.poll(() => hook(page, (h) => h.candlePeriod())).toBe('week');

  // Back to fitting the zoom: the default view is monthly again and the link drops cs.
  await size.selectOption('auto');
  expect(new URL(page.url()).searchParams.get('cs')).toBeNull();
  await expect.poll(() => hook(page, (h) => h.candlePeriod())).toBe('month');
});

/** The colour at the centre of a candle body spanning days [t0, t0 + days). */
const bodyColour = async (page: Page, t0: number, days: number, o: number, c: number) => {
  const rgb = await hook(
    page,
    (h, [t0, days, o, c]) => {
      const k = h.chart.canvas.width / h.chart.canvas.getBoundingClientRect().width;
      const x = (h.chart.scales.x!.getPixelForValue(t0! - 0.5) + h.chart.scales.x!.getPixelForValue(t0! + days! - 0.5)) / 2;
      const y = (h.chart.scales.y!.getPixelForValue(o!) + h.chart.scales.y!.getPixelForValue(c!)) / 2;
      const px = h.chart.canvas.getContext('2d')!.getImageData(Math.round((Math.round(x) + 0.5) * k), Math.round(y * k), 1, 1).data;
      return [px[0]!, px[1]!, px[2]!, px[3]!];
    },
    [t0, days, o, c],
  );
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return { hex: `#${hex(rgb[0]!)}${hex(rgb[1]!)}${hex(rgb[2]!)}`, alpha: rgb[3] };
};

test('six weeks draws daily candles, green up and red down', async ({ page }) => {
  await open(page, 1280, '/power-law/?c=1');
  await expect(page.locator('#candle-hint')).toHaveText(HINT);
  await zoomTo(page, tAt(last[0]) - 42, tAt(last[0]) + 2);
  await expect.poll(() => hook(page, (h) => h.candlePeriod())).toBe('day');
  await expect(page.locator('#candle-hint')).toBeHidden();
  const recent = ohlc.rows.slice(-40, -2);
  const down = recent.find(([, o, , , c]) => c < o * 0.98)!;
  const up = recent.find(([, o, , , c]) => c > o * 1.02)!;
  expect(await bodyColour(page, tAt(down[0]), 1, down[1], down[4])).toEqual({ hex: COLORS.down, alpha: 255 });
  expect(await bodyColour(page, tAt(up[0]), 1, up[1], up[4])).toEqual({ hex: COLORS.up, alpha: 255 });
});

test('two years draws weekly candles, with the week in the tooltip and a hint saying so', async ({ page }) => {
  await open(page, 1280, '/power-law/?c=1');
  await zoomTo(page, tAt(last[0]) - 730, tAt(last[0]) + 2);
  await expect.poll(() => hook(page, (h) => h.candlePeriod())).toBe('week');
  await expect(page.locator('#candle-hint')).toHaveText('Weekly candles at this zoom; zoom in further for daily ones.');
  const weeks = aggregate(ohlc.rows.map(([d, o, h, l, c]) => ({ t: tAt(d), o, h, l, c, partial: false })), 'week');
  const week = weeks.at(-8)!;
  expect(await bodyColour(page, week.t, 7, week.o, week.c)).toEqual({ hex: week.c >= week.o ? COLORS.up : COLORS.down, alpha: 255 });
  // Hover the week's Wednesday: the rows are the whole week's open, high, low and close.
  const close = JSON.parse(readFileSync(new URL('../../data/prices/btc-usd.json', import.meta.url), 'utf8')).rows.find((r: [string, number]) => tAt(r[0]) === week.t + 2)[1];
  const at = await pointOf(page, week.t + 2, close);
  await page.mouse.move(at.x, at.y);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const rows = Object.fromEntries(parseTip(await page.locator('#tt').innerText()).rows.map((r) => [r.label, r.raw]));
  expect(rows).toMatchObject({ 'Bitstamp week open': formatPrice(week.o), 'Bitstamp week high': formatPrice(week.h), 'Bitstamp week low': formatPrice(week.l), 'Bitstamp week close': formatPrice(week.c) });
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
