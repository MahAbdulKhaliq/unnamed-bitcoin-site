// The chart rules from the phase 4 spike: tooltip by date, year ticks on 1 January, and no shaded boxes.
// Expected values come from the embedded data and the model's formulas, never from the page's tooltip code.
import { expect, test } from '@playwright/test';
import { formatPrice } from '../../src/lib/chart/format.ts';
import { COLORS } from '../../src/lib/chart/theme.ts';
import { dateOf } from '../../src/lib/time.ts';
import { bands } from '../../src/modules/power-law/model/bands.ts';
import { dayAt, open, parseTip, pixelOf, tAt, tOfTitle, type Handle, type PageData } from './chart-page.ts';

const LINE_LABELS = ['Top line', 'Fair price', 'Bottom line'] as const;
const MARKER_ROWS = ['Cycle top', 'Cycle bottom', 'Provisional top', 'Provisional low', 'Excluded', 'Breach', 'Projected top', 'Projected bottom'];
const KNOWN = new Set(['BTC price', ...LINE_LABELS, ...MARKER_ROWS]);

/** A marker this close to the cursor, in pixels, takes over the tooltip's date (the chart's SNAP_PX, plus rounding). */
const SNAP_PX = 5.5;

/**
 * Checks everything the tooltip says for the date in its title; returns that date. The title is the date under the
 * cursor (lo..hi), or a marker's date within SNAP_PX of it (`markerPx` is the title date's distance from the cursor).
 */
function judge(data: PageData, text: string, lo: number, hi: number, markerPx: number) {
  const { title, rows } = parseTip(text);
  const T = tOfTitle(title);
  const under = T >= Math.floor(lo) - 1 && T <= Math.ceil(hi) + 1;
  const snapped = markerPx <= SNAP_PX && MARKER_ROWS.some((l) => rows.some((r) => r.label === l));
  expect(under || snapped, `title "${title}" is the date under the cursor (${dateOf(lo)}..${dateOf(hi)}) or a marker's within ${SNAP_PX} px (${markerPx.toFixed(1)} px)`).toBe(true);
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

// Rule 1 runs with the mouse in light and dark, and with taps on a 375 px touch screen.
const MODES = [
  { name: 'light, mouse', width: 1280, colorScheme: 'light', touch: false },
  { name: 'dark, mouse', width: 1280, colorScheme: 'dark', touch: false },
  { name: '375 px, tap', width: 375, colorScheme: 'light', touch: true },
] as const;

for (const mode of MODES) {
  test.describe(`rule 1 (${mode.name}): the tooltip is keyed to the date under the cursor`, () => {
    test.use({ colorScheme: mode.colorScheme, hasTouch: mode.touch, isMobile: mode.touch });
    for (const d of HOVERS) {
      test(d, async ({ page }) => {
        const data = await open(page, mode.width);
        const { x, y } = await pixelOf(page, tAt(d));
        // A pixel spans 6 to 134 days, so try the pixels around the target and check every one; stop on the target date.
        // On a marker's date the tooltip snaps to the marker, so that date must be reached exactly.
        const onMarker = data.extremes.some((e) => e.date === d);
        let reached = false;
        for (const dx of [0, 1, -1, 2, -2]) {
          const px = Math.round(x) + dx;
          if (mode.touch) await page.touchscreen.tap(px, y);
          else await page.mouse.move(px, y);
          // Chart.js handles pointer events on the next animation frame; read the tooltip after it.
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          await expect(page.locator('#tt'), `tooltip after ${mode.touch ? 'tap' : 'mouse move'} at ${px},${Math.round(y)}`).toBeVisible();
          const text = await page.locator('#tt').innerText();
          const markerPx = Math.abs((await pixelOf(page, tOfTitle(parseTip(text).title))).x - px);
          const T = judge(data, text, await dayAt(page, px - 1), await dayAt(page, px + 1), markerPx);
          if ((reached = T === tAt(d))) break;
        }
        if (onMarker) expect(reached, `the tooltip lands on the ${d} marker`).toBe(true);
      });
    }
  });
}

test.describe('rule 1 (375 px, tap)', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('a tapped tooltip stays when the finger lifts (Chromium on Linux then sends a mouseout)', async ({ page }) => {
    await open(page, 375);
    const { x, y } = await pixelOf(page, tAt('2017-12-16'));
    await page.touchscreen.tap(Math.round(x), y);
    await page.locator('canvas').evaluate((c) => {
      c.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'touch' }));
      c.dispatchEvent(new MouseEvent('mouseout'));
    });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await expect(page.locator('#tt')).toBeVisible();
  });
});

test('rule 1: past the last close the tooltip shows the cursor day, with no price', async ({ page }) => {
  const data = await open(page);
  const last = data.prices.at(-1)![0];
  const { x, y } = await pixelOf(page, last);
  // The first pixel past the snap radius of the provisional low, which sits on the last close.
  await page.mouse.move(Math.round(x) + Math.ceil(SNAP_PX), y);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const { title, rows } = parseTip(await page.locator('#tt').innerText());
  expect(tOfTitle(title), title).toBeGreaterThan(last);
  expect(rows.map((r) => r.label)).not.toContain('BTC price');
});

test('rule 2: x tick labels are years, each on 1 January, with clear space between (16 wide, 7 narrow, 5 tiny)', async ({ page }) => {
  for (const [width, count] of [[1280, 16], [992, 16], [991, 7], [375, 7], [360, 5], [320, 5]] as const) {
    await open(page, width);
    const ts = await page.evaluate(() => {
      const ax = (window as unknown as { __powerLaw: Handle }).__powerLaw.chart.scales.x!;
      const items = ax.getLabelItems();
      const ctx = ax.ctx;
      ctx.save();
      const out = ax.ticks.map((k, i) => {
        ctx.font = items[i]!.font.string;
        return { value: k.value, label: String(k.label), px: ax.getPixelForValue(k.value), w: ctx.measureText(String(k.label)).width };
      });
      ctx.restore();
      return out;
    });
    expect(ts).toHaveLength(count);
    for (const [a, b] of ts.slice(1).map((k, i) => [ts[i]!, k] as const)) {
      expect(b.px - b.w / 2 - (a.px + a.w / 2), `space between ${a.label} and ${b.label} at ${width} px`).toBeGreaterThanOrEqual(3);
    }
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
