// The power-law page's own controls around the chart: Enlarge chart, the collapsible panels and the legend toggles.
import { expect, test, type Page } from './test.ts';
import { open, type Handle } from './chart-page.ts';
import { bands } from '../../src/modules/power-law/model/bands.ts';
import type { Params } from '../../src/modules/power-law/model/types.ts';

const chartInfo = (page: Page) =>
  page.evaluate(() => {
    const h = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    return { ticks: h.chart.scales.x!.ticks.length, labels: h.chart.data.datasets.map((d) => d.label!), placed: h.labels().map((l) => l.text) };
  });

test('the chart sits beside the readout; Enlarge gives it the row and 16 year ticks, and a link to the readout brings it back', async ({ page }) => {
  await open(page, 1440);
  const [chart, readout] = await Promise.all([page.locator('#bands').boundingBox(), page.locator('#standing').boundingBox()]);
  expect(readout!.x).toBeGreaterThan(chart!.x + chart!.width - 1);
  expect(Math.abs(readout!.y - chart!.y)).toBeLessThan(2);
  expect((await chartInfo(page)).ticks).toBe(7);

  const enlarge = page.getByRole('button', { name: 'Enlarge chart' });
  // An icon button: no visible text, its name comes from aria-label.
  expect((await enlarge.innerText()).trim()).toBe('');
  await expect(enlarge.locator('svg')).toBeVisible();
  await enlarge.click();
  await expect(enlarge).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#standing')).toBeHidden();
  await expect.poll(async () => (await chartInfo(page)).ticks).toBe(16);

  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: /Where Bitcoin stands/ }).click();
  await expect(page.locator('#standing')).toBeVisible();
  await expect(enlarge).toHaveAttribute('aria-pressed', 'false');
});

test('every panel but the chart collapses from its heading, and an index link opens a closed panel', async ({ page }) => {
  await open(page, 1440);
  for (const id of ['standing', 'settings', 'notes', 'eras', 'cycles']) {
    const button = page.locator(`#${id} h2 button`);
    const body = page.locator(`#${await button.getAttribute("aria-controls")}`);
    await expect(button, id).toHaveAttribute('aria-expanded', 'true');
    await button.click();
    await expect(button, id).toHaveAttribute('aria-expanded', 'false');
    await expect(body, id).toBeHidden();
    // The heading keeps its role and name.
    await expect(page.locator(`#${id}`).getByRole('heading', { level: 2 })).toBeVisible();
  }
  await expect(page.locator('#bands h2 button')).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: /Model settings/ }).click();
  await expect(page.locator('#settings h2 button')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('form', { name: 'Model settings' })).toBeVisible();
});

const GROUPS = {
  Top: { datasets: ['Top line'] },
  Fair: { datasets: ['Fair price'] },
  Bottom: { datasets: ['Bottom line'] },
  'Cycle tops and bottoms': { datasets: ['Cycle top', 'Cycle bottom'] },
  'Provisional and projected': { datasets: ['Provisional low', 'Projected top', 'Projected bottom'] },
  'First close above top': { datasets: ['Breach'] },
  'Excluded (2011, Mar 2020)': { datasets: ['Excluded'] },
} as const;

test('each legend toggle hides its lines or markers with their labels, and shows them again', async ({ page }) => {
  await open(page, 1440);
  const legend = page.locator('.legend');
  const before = await chartInfo(page);
  for (const [name, { datasets }] of Object.entries(GROUPS)) {
    const button = legend.getByRole('button', { name, exact: true });
    await button.click();
    await expect(button, name).toHaveAttribute('aria-pressed', 'false');
    const off = await chartInfo(page);
    for (const d of datasets) expect(off.labels, `${name} hides ${d}`).not.toContain(d);
    expect(off.labels.length).toBe(before.labels.length - datasets.length);
    await button.click();
    await expect(button, name).toHaveAttribute('aria-pressed', 'true');
    expect((await chartInfo(page)).labels).toEqual(before.labels);
  }
  // The provisional and projected labels go with their markers.
  await legend.getByRole('button', { name: 'Provisional and projected' }).click();
  expect((await chartInfo(page)).placed.filter((t) => /provisional|top|low|bottom/.test(t) && !/^\d{4}$/.test(t))).toEqual([]);
  // Price, live price and candles are keys, not toggles.
  for (const name of ['Above top', 'Between lines (or before 2013)', 'Below bottom', 'Live price', 'Dashed: outside the fitted data']) {
    await expect(legend.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
});

test('past and estimated halvings are two legend toggles, both off at first, each drawing its own lines', async ({ page }) => {
  const data = await open(page, 1440);
  const future = JSON.parse((await page.locator('#pl-data').textContent())!).projections.measured.futureHalvings as { date: string }[];
  const drawn = () => page.evaluate(() => (window as unknown as { __powerLaw: Handle }).__powerLaw.halvings());
  const ahead = future.map((h) => Math.round((Date.parse(`${h.date}T00:00:00Z`) - Date.UTC(2009, 0, 3)) / 86_400_000));
  const legend = page.locator('.legend');
  const past = legend.getByRole('button', { name: 'Halvings', exact: true });
  const next = legend.getByRole('button', { name: 'Next halvings (estimated)', exact: true });
  for (const b of [past, next]) await expect(b).toHaveAttribute('aria-pressed', 'false');
  expect(await drawn()).toEqual([]);
  await next.click();
  await expect(next).toHaveAttribute('aria-pressed', 'true');
  expect(await drawn()).toEqual(ahead);
  await past.click();
  expect(await drawn()).toEqual([...data.halvings, ...ahead]);
  await next.click();
  expect(await drawn()).toEqual(data.halvings);
});

test('the price line across the chart is a legend toggle, on at first', async ({ page }) => {
  const data = await open(page, 1440);
  const guide = () => page.evaluate(() => (window as unknown as { __powerLaw: Handle }).__powerLaw.guide());
  const button = page.locator('.legend').getByRole('button', { name: 'Price line', exact: true });
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect((await guide())?.value).toBe(data.prices.at(-1)![1]);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(await guide()).toBeNull();
  // The price tag stays.
  expect((await page.evaluate(() => (window as unknown as { __powerLaw: Handle }).__powerLaw.tags())).map((t) => t.id)).toContain('today');
});

test('a short lede says what the lines are and how the readout places today', async ({ page }) => {
  await open(page, 1440);
  await expect(page.locator('.pl-lede')).toHaveText("Bitcoin's daily price on log scales, with a top, fair and bottom line fitted to its past cycle tops and bottoms. The readout says where today sits between the bottom line (0%) and the top line (100%).");
});

test('the cycle table (§4) sits beside the era table (§5), and the notes (§6) take the full width below', async ({ page }) => {
  await open(page, 1440);
  const sec = (id: string) => page.locator(`#${id} .sec`);
  await expect(sec('cycles')).toHaveText('§4');
  await expect(sec('eras')).toHaveText('§5');
  await expect(sec('notes')).toHaveText('§6');
  await expect(page.getByRole('navigation', { name: 'Sections' }).locator('.n')).toHaveText(['§1', '§2', '§3', '§4', '§5', '§6', '']);
  const [cycles, eras, notes] = await Promise.all(['cycles', 'eras', 'notes'].map((id) => page.locator(`#${id}`).boundingBox()));
  expect(Math.abs(cycles!.y - eras!.y)).toBeLessThan(2);
  expect(eras!.x).toBeGreaterThan(cycles!.x + cycles!.width - 1);
  expect(notes!.y).toBeGreaterThan(Math.max(cycles!.y + cycles!.height, eras!.y + eras!.height) - 1);
  expect(notes!.width).toBeGreaterThan(cycles!.width + eras!.width);
  // Each note fills the panel body's width.
  const fill = await page.locator('#notes-content').evaluate((body) => {
    const inner = body.clientWidth - parseFloat(getComputedStyle(body).paddingLeft) - parseFloat(getComputedStyle(body).paddingRight);
    return [...body.querySelectorAll('.note')].map((p) => inner - p.getBoundingClientRect().width);
  });
  for (const gap of fill) expect(gap).toBeLessThan(1);
  // The headers wrap, so neither table scrolls sideways in its half of the row.
  for (const id of ['standing-extremes', 'standing-eras']) {
    const wrap = page.locator(`#${id} .table-wrap`);
    expect(await wrap.evaluate((w) => w.scrollWidth - w.clientWidth), id).toBeLessThanOrEqual(1);
  }
  const head = page.locator('#standing-extremes th').last();
  expect((await head.boundingBox())!.height).toBeGreaterThan(30);
});

test('the readout links to By halving era and to the cycle table, and opens each', async ({ page }) => {
  await open(page, 1440);
  await page.locator('#eras h2 button').click();
  await expect(page.locator('#standing-eras')).toBeHidden();
  const see = page.locator('#standing .see');
  await expect(see).toHaveText('See ‘By halving era’ and ‘Cycle bottoms on these lines’');
  await see.getByRole('link', { name: 'By halving era' }).click();
  await expect(page).toHaveURL(/#eras$/);
  await expect(page.locator('#standing-eras')).toBeVisible();
  await expect(page.locator('#eras h2')).toBeInViewport();
  // The second link opens the cycle table and is named as its panel is.
  await page.locator('#cycles h2 button').click();
  await expect(page.locator('#standing-extremes')).toBeHidden();
  const cycles = see.getByRole('link', { name: 'Cycle bottoms on these lines' });
  await expect(cycles).toHaveText(await page.locator('#standing-extremes-title').innerText());
  await cycles.click();
  await expect(page).toHaveURL(/#cycles$/);
  await expect(page.locator('#standing-extremes')).toBeVisible();
});

test('the notes say Personal (latest fit) is the conservative model, with fair prices that match both fits at the last close', async ({ page }) => {
  const data = await open(page, 1440);
  const presets = JSON.parse((await page.locator('#pl-data').textContent())!).presets as Record<'traditional', { params: Params }>;
  const [t] = data.prices.at(-1)!;
  const money = (p: number) => `$${Math.round(p).toLocaleString('en-US')}`;
  const [latest, traditional] = [bands(data.params).fair(t), bands(presets.traditional.params).fair(t)];
  const note = page.locator('#conservative-note');
  await expect(note).toContainText('Personal (latest fit) is the conservative model.');
  await expect(note).toContainText('leaves out the 2011 cycle');
  await expect(note.locator('[data-fair-latest]')).toHaveText(money(latest));
  await expect(note.locator('[data-fair-traditional]')).toHaveText(money(traditional));
  expect(latest).toBeLessThan(traditional);
  await expect(page.locator('#notes')).toContainText('moving the goalposts');
});
