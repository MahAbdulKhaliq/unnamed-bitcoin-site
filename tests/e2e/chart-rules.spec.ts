// The chart rules from the phase 4 spike: tooltip by date, year ticks on 1 January, and no shaded boxes.
// Expected values come from the embedded data and the model's formulas, never from the page's tooltip code.
import { expect, test, type Page } from '@playwright/test';
import { formatPrice } from '../../src/lib/chart/format.ts';
import { COLORS } from '../../src/lib/chart/theme.ts';
import { dateOf, parseUtcDate, tOf } from '../../src/lib/time.ts';
import { bands } from '../../src/modules/power-law/model/bands.ts';
import type { Extreme, Params } from '../../src/modules/power-law/model/types.ts';

interface PageData { params: Params; prices: [number, number][]; extremes: Extreme[] }
const tAt = (d: string) => tOf(parseUtcDate(d));
const LINE_LABELS = ['Top line', 'Fair price', 'Bottom line'] as const;
const KNOWN = new Set(['BTC price', ...LINE_LABELS, 'Cycle top', 'Cycle bottom', 'Provisional top', 'Provisional low', 'Excluded', 'Breach', 'Projected top', 'Projected bottom']);

type Scale = { getPixelForValue(v: number): number; getValueForPixel(p: number): number; ticks: { value: number; label: unknown }[] };
type Handle = {
  chart: { canvas: HTMLCanvasElement; scales: Record<string, Scale>; chartArea: { top: number; bottom: number }; data: { datasets: { label?: string; fill?: unknown }[] } };
  colourOn(t: number): string;
};

async function open(page: Page, width = 1280) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/power-law/');
  await page.waitForFunction(() => 'chart' in ((window as { __powerLaw?: object }).__powerLaw ?? {}));
  return JSON.parse((await page.locator('#pl-data').textContent())!) as PageData;
}

/** Client-space pixel of day t on the x axis, and the plot's vertical middle. */
const pixelOf = (page: Page, t: number) =>
  page.evaluate((t) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    const r = chart.canvas.getBoundingClientRect();
    return { x: r.left + chart.scales.x!.getPixelForValue(t), y: r.top + (chart.chartArea.top + chart.chartArea.bottom) / 2 };
  }, t);

/** The day at client-space pixel x. */
const dayAt = (page: Page, x: number) =>
  page.evaluate((x) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    return chart.scales.x!.getValueForPixel(x - chart.canvas.getBoundingClientRect().left);
  }, x);

const tOfTitle = (title: string) => Math.round((Date.parse(`${title} UTC`) - Date.parse('2009-01-03T00:00:00Z')) / 86_400_000);

function parseTip(text: string) {
  const [title, ...lines] = text.split('\n').map((s) => s.trim()).filter(Boolean);
  const rows = lines.map((l) => /^(.+?): \$([\d,.]+)$/.exec(l)!).map((m) => ({ label: m[1]!, value: Number(m[2]!.replace(/,/g, '')), raw: `$${m[2]}` }));
  return { title: title!, rows };
}

/** Checks everything the tooltip says for the date in its title; returns that date. */
function judge(data: PageData, text: string, lo: number, hi: number) {
  const { title, rows } = parseTip(text);
  const T = tOfTitle(title);
  expect(T, `title "${title}" is the date under the cursor (${dateOf(lo)}..${dateOf(hi)})`).toBeGreaterThanOrEqual(Math.floor(lo) - 1);
  expect(T, `title "${title}" is the date under the cursor (${dateOf(lo)}..${dateOf(hi)})`).toBeLessThanOrEqual(Math.ceil(hi) + 1);
  const labels = rows.map((r) => r.label);
  expect(new Set(labels).size, `each series once: ${labels.join(', ')}`).toBe(labels.length);
  for (const l of labels) expect(KNOWN, l).toContain(l);
  const close = data.prices.find(([x]) => x === T)?.[1];
  const price = rows.find((r) => r.label === 'BTC price');
  if (close === undefined) expect(price, `no price row on ${title}`).toBeUndefined();
  else expect(price?.raw, `price on ${title}`).toBe(formatPrice(close));
  const line = bands(data.params);
  const fn = { 'Top line': line.top, 'Fair price': line.fair, 'Bottom line': line.bottom };
  for (const l of LINE_LABELS) {
    const r = rows.find((x) => x.label === l);
    expect(r, l).toBeDefined();
    expect(Math.abs(r!.value / fn[l](T) - 1), `${l} on ${title}`).toBeLessThan(0.005);
  }
  for (const [label, kind] of [['Cycle top', 'top'], ['Cycle bottom', 'bottom']] as const) {
    const e = data.extremes.find((x) => x.kind === kind && x.status === 'confirmed' && tAt(x.date) === T);
    expect(rows.find((x) => x.label === label)?.raw, `${label} row on ${title}`).toBe(e && formatPrice(e.price));
  }
  return T;
}

const HOVERS = ['2013-12-04', '2017-12-16', '2022-11-09', '2026-12-05', '2019-06-29', '2011-06-08', '2035-06-15'];

test.describe('rule 1: the tooltip is keyed to the date under the cursor', () => {
  for (const d of HOVERS) {
    test(d, async ({ page }) => {
      const data = await open(page);
      const { x, y } = await pixelOf(page, tAt(d));
      // A pixel spans 10 to 30 days here, so try the pixels around the target and check every one; stop on the target date.
      for (const dx of [0, 1, -1, 2, -2]) {
        const px = Math.round(x) + dx;
        await page.mouse.move(px, y);
        const T = judge(data, await page.locator('#tt').innerText(), await dayAt(page, px - 1), await dayAt(page, px + 1));
        if (T === tAt(d)) break;
      }
    });
  }
});

test('rule 2: x tick labels are years, each on 1 January (16 wide, 7 narrow)', async ({ page }) => {
  for (const [width, count] of [[1280, 16], [375, 7]] as const) {
    await open(page, width);
    const ts = await page.evaluate(() => (window as unknown as { __powerLaw: Handle }).__powerLaw.chart.scales.x!.ticks.map((k) => ({ value: k.value, label: String(k.label) })));
    expect(ts).toHaveLength(count);
    for (const k of ts) {
      expect(k.label).toMatch(/^\d{4}$/);
      const [want, got] = [await pixelOf(page, tAt(`${k.label}-01-01`)), await pixelOf(page, k.value)];
      expect(Math.abs(want.x - got.x), `${k.label} tick`).toBeLessThanOrEqual(1);
    }
  }
});

test('rule 3: no shaded areas, and empty plot regions stay unpainted', async ({ page }) => {
  await open(page);
  const fills = await page.evaluate(() =>
    (window as unknown as { __powerLaw: Handle }).__powerLaw.chart.data.datasets.filter((d) => d.fill !== undefined && d.fill !== false).map((d) => d.label),
  );
  expect(fills).toEqual([]);
  // Midway between ticks and between price decades, away from every line and marker.
  const probes: [string, number][] = [['2012-07-02', 3.16e5], ['2016-01-01', 3.16e-1], ['2043-01-01', 3.16], ['2033-01-01', 3.16e8]];
  const alpha = await page.evaluate((pts) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    const k = chart.canvas.width / chart.canvas.getBoundingClientRect().width;
    const ctx = chart.canvas.getContext('2d')!;
    return pts.map(([t, p]) => ctx.getImageData(Math.round(chart.scales.x!.getPixelForValue(t) * k), Math.round(chart.scales.y!.getPixelForValue(p) * k), 1, 1).data[3]);
  }, probes.map(([d, p]) => [tAt(d), p] as [number, number]));
  expect(alpha).toEqual([0, 0, 0, 0]);
});

test('price colour by zone: orange at the 2017 top, not orange at the 2018 bottom, gray before 2013', async ({ page }) => {
  await open(page);
  const colour = (d: string) => page.evaluate((t) => (window as unknown as { __powerLaw: Handle }).__powerLaw.colourOn(t), tAt(d));
  expect(await colour('2017-12-16')).toBe(COLORS.top);
  expect([COLORS.price, COLORS.bottom]).toContain(await colour('2018-12-15'));
  expect(await colour('2011-06-08')).toBe(COLORS.price);
  expect(await colour('2012-12-31')).toBe(COLORS.price);
});
