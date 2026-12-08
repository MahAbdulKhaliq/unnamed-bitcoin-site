// The chart rules from the phase 4 spike: tooltip by date, year ticks on 1 January, and no shaded boxes.
// Expected values come from the embedded data and the model's formulas, never from the page's tooltip code.
import { expect, test, type Page } from './test.ts';
import { formatPrice } from '../../src/lib/chart/format.ts';
import { PALETTES } from '../../src/lib/chart/theme.ts';
import { dateOf } from '../../src/lib/time.ts';
import { bands } from '../../src/modules/power-law/model/bands.ts';
import { dayAt, open, parseTip, pixelOf, pointOf, tAt, tOfTitle, type Handle, type PageData } from './chart-page.ts';

const LINE_LABELS = ['Top line', 'Fair price', 'Bottom line'] as const;
const MARKER_ROWS = ['Cycle top', 'Cycle bottom', 'Provisional top', 'Provisional low', 'Excluded', 'Breach', 'Projected top', 'Projected bottom'];
const KNOWN = new Set(['BTC price', ...LINE_LABELS, ...MARKER_ROWS]);

/** Pointing this close to a marker's centre, in pixels, takes over the tooltip's date (the chart's SNAP_PX, plus rounding). */
const SNAP_PX = 8.5;

/** Client-space distance from (cx, cy) to the nearest drawn marker on day t; Infinity when none is drawn on t. */
const markerDistance = (page: Page, t: number, cx: number, cy: number) =>
  page.evaluate(
    ([t, cx, cy, labels]) => {
      const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
      const r = chart.canvas.getBoundingClientRect();
      const pts = chart.data.datasets.filter((d) => (labels as string[]).includes(d.label!)).flatMap((d) => d.data.filter((p) => Math.round(p.x) === t));
      return Math.min(Infinity, ...pts.map((p) => Math.hypot(r.left + chart.scales.x!.getPixelForValue(p.x) - (cx as number), r.top + chart.scales.y!.getPixelForValue(p.y) - (cy as number))));
    },
    [t, cx, cy, MARKER_ROWS] as const,
  );

/** Moves the mouse, or taps, at (x, y) and returns the tooltip's text once Chart.js has handled the event. */
async function pointAt(page: Page, x: number, y: number, touch: boolean) {
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.move(x, y);
  // Chart.js handles pointer events on the next animation frame; read the tooltip after it.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(page.locator('#tt'), `tooltip after ${touch ? 'tap' : 'mouse move'} at ${x},${Math.round(y)}`).toBeVisible();
  return page.locator('#tt').innerText();
}

/**
 * Checks everything the tooltip says for the date in its title; returns that date. The title is the date under the
 * cursor (lo..hi), or the date of a marker the cursor points at (`markerPx`: its distance from the cursor).
 */
function judge(data: PageData, text: string, lo: number, hi: number, markerPx: number) {
  const { title, rows } = parseTip(text);
  const T = tOfTitle(title);
  const under = T >= Math.floor(lo) - 1 && T <= Math.ceil(hi) + 1;
  const snapped = markerPx <= SNAP_PX;
  expect(under || snapped, `title "${title}" is the date under the cursor (${dateOf(lo)}..${dateOf(hi)}) or of a marker within ${SNAP_PX} px (${markerPx.toFixed(1)} px)`).toBe(true);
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
        // A pixel spans 6 to 134 days, so check the pixels around the target at mid-plot, away from the markers.
        for (const dx of [0, 1, -1, 2, -2]) {
          const px = Math.round(x) + dx;
          const text = await pointAt(page, px, y, mode.touch);
          const markerPx = await markerDistance(page, tOfTitle(parseTip(text).title), px, y);
          judge(data, text, await dayAt(page, px - 1), await dayAt(page, px + 1), markerPx);
        }
        // Pointing at a marker lands on its date exactly, with its row.
        const e = data.extremes.find((x) => x.date === d);
        if (e) {
          const at = await pointOf(page, tAt(d), e.price);
          const text = await pointAt(page, Math.round(at.x), Math.round(at.y), mode.touch);
          const T = judge(data, text, tAt(d), tAt(d), await markerDistance(page, tAt(d), Math.round(at.x), Math.round(at.y)));
          expect(T, `the tooltip lands on the ${d} marker`).toBe(tAt(d));
        }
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

  test('a long dragging finger keeps the tooltip under it, and leaves it there on lift', async ({ page }) => {
    const data = await open(page, 375);
    const { x: x0, y } = await pixelOf(page, tAt('2012-01-01'));
    const { x: x1 } = await pixelOf(page, tAt('2022-06-01'));
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const check = async (px: number) => {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const text = await page.locator('#tt').innerText();
      judge(data, text, await dayAt(page, px - 1), await dayAt(page, px + 1), await markerDistance(page, tOfTitle(parseTip(text).title), px, y));
    };
    await touch('touchStart', Math.round(x0));
    let px = Math.round(x0);
    for (let i = 1; i <= 12; i++) {
      px = Math.round(x0 + ((x1 - x0) * i) / 12);
      await touch('touchMove', px);
      await check(px);
    }
    await touch('touchEnd', px);
    await check(px);
  });
});

for (const width of [1280, 375, 320]) {
  test(`rule 1 (${width} px): every pixel from 2023 to the last close shows its own date`, async ({ page }) => {
    const data = await open(page, width);
    const { x: x0, y } = await pixelOf(page, tAt('2023-01-01'));
    const { x: x1 } = await pixelOf(page, data.prices.at(-1)![0]);
    for (let px = Math.round(x0); px <= Math.round(x1); px++) {
      const text = await pointAt(page, px, y, false);
      judge(data, text, await dayAt(page, px - 1), await dayAt(page, px + 1), await markerDistance(page, tOfTitle(parseTip(text).title), px, y));
    }
  });

  test(`rule 1 (${width} px): just past the last close the tooltip shows the cursor day, with no price`, async ({ page }) => {
    const data = await open(page, width);
    const last = data.prices.at(-1)![0];
    const { x, y } = await pixelOf(page, last);
    // The first pixel a few days past the last close (an older version showed the last close's date there).
    let px = Math.round(x) + 1;
    while ((await dayAt(page, px)) < last + 3) px++;
    const { title, rows } = parseTip(await pointAt(page, px, y, false));
    expect(tOfTitle(title), title).toBeGreaterThan(last);
    expect(rows.map((r) => r.label)).not.toContain('BTC price');
  });
}

test('rule 2: x tick labels are years, each on 1 January, with clear space between (16 wide, 7 narrow, 5 tiny)', async ({ page }) => {
  for (const [width, count] of [[1099, 16], [1066, 16], [1065, 7], [1100, 7], [396, 7], [395, 5], [375, 5], [320, 5]] as const) {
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
  // Midway between ticks (of both the 16 and the 7 tier) and between price decades, away from every line and marker.
  const probes: [string, number][] = [['2012-07-02', 3.16e5], ['2014-07-01', 3.16e-1], ['2043-01-01', 3.16], ['2033-01-01', 3.16e8]];
  const alpha = await page.evaluate((pts) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    const k = chart.canvas.width / chart.canvas.getBoundingClientRect().width;
    const ctx = chart.canvas.getContext('2d')!;
    return pts.map(([t, p]) => ctx.getImageData(Math.round(chart.scales.x!.getPixelForValue(t) * k), Math.round(chart.scales.y!.getPixelForValue(p) * k), 1, 1).data[3]);
  }, probes.map(([d, p]) => [tAt(d), p] as [number, number]));
  expect(alpha).toEqual([0, 0, 0, 0]);
});

test('price colour by zone: orange at the 2017 top, not orange at the 2018 bottom, gray before 2013, in either scheme', async ({ page }) => {
  for (const scheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const COLORS = PALETTES[scheme];
    await open(page);
    const colour = (d: string) => page.evaluate((t) => (window as unknown as { __powerLaw: Handle }).__powerLaw.colourOn(t), tAt(d));
    expect(await colour('2017-12-16')).toBe(COLORS.top);
    expect([COLORS.price, COLORS.bottom]).toContain(await colour('2018-12-15'));
    expect(await colour('2011-06-08')).toBe(COLORS.price);
    expect(await colour('2012-12-31')).toBe(COLORS.price);
  }
});
