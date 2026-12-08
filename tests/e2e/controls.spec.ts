// 4.4: presets, reset, URL state, invariant warnings and the uncertainty toggle, driven through the form.
import { expect, test, type Page } from './test.ts';
import { formatPrice } from '../../src/lib/chart/format.ts';
import { bands } from '../../src/modules/power-law/model/bands.ts';
import { datasets, open, parseTip, pixelOf, pointOf, tAt, tOfTitle } from './chart-page.ts';

const FITTED = ['nFair', 'AFair', 'topP', 'topC', 'botP', 'botC'] as const;
const KEYS = [...FITTED, 'topS', 'botS'] as const;
const form = (page: Page) => page.getByRole('form', { name: 'Model settings' });
const inputValues = (page: Page) => Promise.all(KEYS.map((k) => form(page).locator(`input[name=${k}]`).inputValue()));

/** The tooltip on day `d`, pointing at that day's close and the pixels around it until the title is that day. */
async function tooltipOn(page: Page, d: string) {
  const close = (await datasets(page)).find((s) => s.label === 'BTC price')!.data.find(([t]) => t === tAt(d))![1]!;
  const { x, y } = await pointOf(page, tAt(d), close);
  const want = new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  for (const dx of [0, 1, -1, 2, -2]) {
    await page.mouse.move(Math.round(x) + dx, y);
    const tip = parseTip(await page.locator('#tt').innerText());
    if (tip.title === want) return tip;
  }
  throw new Error(`no pixel near ${d} shows ${want}`);
}

/** Past the data a pixel spans weeks, so hover near `d` and return the tooltip with the day its title names. */
async function tooltipNear(page: Page, d: string) {
  const { x, y } = await pixelOf(page, tAt(d));
  await page.mouse.move(Math.round(x), y);
  const tip = parseTip(await page.locator('#tt').innerText());
  return { ...tip, t: tOfTitle(tip.title) };
}

const point = async (page: Page, label: string) => (await datasets(page)).find((s) => s.label === label)!.data[0]!;

test('the page opens on the latest fit, with uncertainty off', async ({ page }) => {
  const data = await open(page);
  await expect(form(page).getByLabel('Preset')).toHaveValue('latest');
  expect(await inputValues(page)).toEqual(KEYS.map((k) => String(data.params[k])));
  await expect(form(page).getByLabel('Show uncertainty (p5 to p95)')).not.toBeChecked();
  expect((await datasets(page)).map((s) => s.label)).not.toContain('Top line p5');
  await expect(page.locator('#uncertainty-note')).toBeHidden();
  await expect(page.locator('#warnings')).toBeHidden();
  expect(new URL(page.url()).search).toBe('');
});

test('the Prototype preset restores the prototype: fair $107,774 on 2026-12-05 and its projections', async ({ page }) => {
  const data = await open(page);
  await form(page).getByLabel('Preset').selectOption('prototype');
  expect(await inputValues(page)).toEqual(KEYS.map((k) => String(data.prototype[k])));
  const tip = await tooltipOn(page, '2026-12-05');
  expect(tip.rows.find((r) => r.label === 'Fair price')?.raw).toBe('$107,774');
  // +500 and +830 days after the assumed 2028-04-20 halving, priced on the prototype's lines (DESIGN, Verification).
  const [topT, topPrice] = await point(page, 'Projected top');
  const [botT, botPrice] = await point(page, 'Projected bottom');
  expect([topT, botT]).toEqual([tAt('2029-09-02'), tAt('2030-07-29')]);
  expect(Math.abs(topPrice! - 302_661)).toBeLessThan(2);
  expect(Math.abs(botPrice! - 101_887)).toBeLessThan(2);
  expect(new URL(page.url()).searchParams.get('projection')).toBe('prototype');
});

test('the Traditional preset draws Bitbo’s three power laws: fit 10^-17.016 t^5.845, support 0.35x, resistance 10^-13.369 t^5.029', async ({ page }) => {
  await open(page);
  await form(page).getByLabel('Preset').selectOption('traditional');
  await expect(form(page).getByLabel('Preset')).toHaveValue('traditional');
  // Written out from the published formula, not from the preset's params.
  const t = tAt('2026-12-05');
  const fair = 10 ** -17.016 * t ** 5.845;
  const tip = await tooltipOn(page, '2026-12-05');
  const row = (label: string) => tip.rows.find((r) => r.label === label)?.raw;
  // Resistance measured from Bitbo's chart: 10^3.647 x t^-0.816 times the fit line.
  const resistance = 10 ** (-17.016 + 3.647) * t ** (5.845 - 0.816);
  expect([row('Fair price'), row('Top line'), row('Bottom line')]).toEqual([formatPrice(fair), formatPrice(resistance), formatPrice(fair * 0.35)]);
  expect(await inputValues(page)).toEqual(['5.845', String(10 ** -17.016), '0', String(Math.LN10 * 3.647), '0', String(Math.log(1 / 0.35)), '-0.816', '0']);
  // Its invariant warnings are hidden by design; an edit makes the view custom and brings them back.
  await expect(page.locator('#warnings')).toBeHidden();
  await form(page).locator('input[name=topC]').fill('1.3');
  await expect(form(page).getByLabel('Preset')).toHaveValue('custom');
  await expect(page.locator('#warnings')).toBeVisible();
  await form(page).getByLabel('Preset').selectOption('traditional');
  await expect(page.locator('#warnings')).toBeHidden();
  // The headline follows the preset, and Reset goes back to the latest fit.
  await expect(page.locator('#standing-headline')).toContainText('Based on this fit');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(form(page).getByLabel('Preset')).toHaveValue('latest');
});

test('a URL round-trip restores the exact view', async ({ page, context }) => {
  await open(page);
  await form(page).locator('input[name=topC]').fill('123.45678901234567');
  await form(page).getByLabel('Bottom anchor').selectOption('ls');
  await form(page).getByLabel('Show uncertainty (p5 to p95)').check();
  await expect(form(page).getByLabel('Preset')).toHaveValue('custom');
  const url = page.url();
  const [values, sets] = [await inputValues(page), await datasets(page)];

  const other = await context.newPage();
  await open(other, 1280, url.slice(url.indexOf('/power-law/')));
  expect(await inputValues(other)).toEqual(values);
  expect(Number(values[3])).toBe(123.45678901234567);
  await expect(form(other).getByLabel('Bottom anchor')).toHaveValue('ls');
  await expect(form(other).getByLabel('Show uncertainty (p5 to p95)')).toBeChecked();
  expect(await datasets(other)).toEqual(sets);
  await other.close();
});

test('the anchor changes botC only, and Reset restores the latest fit', async ({ page }) => {
  const data = await open(page);
  const before = await inputValues(page);
  await form(page).getByLabel('Bottom anchor').selectOption('ls');
  const after = await inputValues(page);
  expect(after.slice(0, 5)).toEqual(before.slice(0, 5));
  expect(after[5]).not.toBe(before[5]);
  await form(page).getByRole('button', { name: 'Reset' }).click();
  expect(await inputValues(page)).toEqual(KEYS.map((k) => String(data.params[k])));
  await expect(form(page).getByLabel('Bottom anchor')).toHaveValue('latest');
  expect(new URL(page.url()).search).toBe('');
});

test('a crossing setting shows a warning and is drawn as typed, not clamped', async ({ page }) => {
  const data = await open(page);
  await form(page).locator('input[name=topC]').fill('-20');
  await expect(page.locator('#warnings')).toBeVisible();
  await expect(page.locator('#warnings li').first()).toContainText('top coefficient -20');
  await expect(form(page).locator('input[name=topC]')).toHaveValue('-20');
  const tip = await tooltipNear(page, '2030-01-01');
  const t = tip.t;
  const line = bands({ ...data.params, topC: -20 });
  expect(tip.rows.find((r) => r.label === 'Top line')?.raw).toBe(formatPrice(line.top(t)));
  expect(line.top(t)).toBeLessThan(line.fair(t));
});

test('uncertainty draws dotted p5 and p95 lines with no fill, adds ranges to the tooltip, and explains invalid draws', async ({ page }) => {
  await open(page);
  await form(page).getByLabel('Show uncertainty (p5 to p95)').check();
  const ranges = (await datasets(page)).filter((s) => / p(5|95)$/.test(s.label));
  expect(ranges.map((s) => s.label)).toEqual(['Top line p5', 'Top line p95', 'Bottom line p5', 'Bottom line p95']);
  for (const s of ranges) {
    expect(s.dash).toEqual([2, 3]);
    expect(s.fill ?? false).toBe(false);
  }
  const report = JSON.parse((await page.request.get('/power-law/').then((r) => r.text())).match(/id="pl-data"[^>]*>(.*?)<\/script>/s)![1]!) as { bootstrap: { t: number; top: number[] }[] };
  // Expected: the quarterly p5 and p95 around the tooltip's day, interpolated in log–log space.
  const tip = await tooltipNear(page, '2030-01-01');
  const j = report.bootstrap.findIndex((p) => p.t >= tip.t);
  const [a, b] = [report.bootstrap[j - 1]!, report.bootstrap[j]!];
  const w = Math.log(tip.t / a.t) / Math.log(b.t / a.t);
  const at = (q: 0 | 2) => Math.exp(Math.log(a.top[q]!) * (1 - w) + Math.log(b.top[q]!) * w);
  expect(tip.rows.find((r) => r.label === 'Top range, latest fit (p5–p95)')?.raw).toBe(`${formatPrice(at(0))}–${formatPrice(at(2))}`);
  await expect(page.locator('#uncertainty-note')).toBeVisible();
  await expect(page.locator('#uncertainty-note')).toContainText('291 draws (1.5%) were left out');
  await form(page).getByLabel('Show uncertainty (p5 to p95)').uncheck();
  expect((await datasets(page)).filter((s) => / p(5|95)$/.test(s.label))).toEqual([]);
});

test('the arrow keys nudge each param by 1% at any scale, and any typed value stays valid', async ({ page }) => {
  const data = await open(page);
  // The slopes are 0 on the latest fit: a nudge from 0 is 0.01.
  for (const k of ['topS', 'botS'] as const) {
    const input = form(page).locator(`input[name=${k}]`);
    expect(await input.inputValue()).toBe('0');
    await input.press('ArrowUp');
    expect(await input.inputValue()).toBe('0.01');
  }
  for (const k of FITTED) {
    const input = form(page).locator(`input[name=${k}]`);
    await input.press('ArrowUp');
    expect(Number(await input.inputValue()) / data.params[k], k).toBeCloseTo(1.01, 12);
    await input.press('ArrowDown');
    expect(Number(await input.inputValue()) / data.params[k], k).toBeCloseTo(1.01 * 0.99, 12);
    await input.fill('5');
    expect(await input.evaluate((el: HTMLInputElement) => el.validity.valid), `${k} = 5 is valid`).toBe(true);
  }
});

test('each fitted number sits in the compartment of its line', async ({ page }) => {
  await open(page);
  const compartments = { Fair: ['nFair', 'AFair'], 'Top line': ['topP', 'topC', 'topS'], 'Bottom line': ['botP', 'botC', 'botS'] };
  for (const [legend, keys] of Object.entries(compartments)) {
    const group = form(page).getByRole('group', { name: legend, exact: true });
    expect(await group.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).name)), legend).toEqual(keys);
  }
});
