// What the chart draws besides the tooltip: dashed extrapolation, marker fills, excluded points, breaches, and which
// lines each param moves. Expected values come from the embedded data and the model's formulas.
import { expect, test, type Page } from './test.ts';
import { bands } from '../../src/modules/power-law/model/bands.ts';
import { open, tAt, type Handle } from './chart-page.ts';

type Drawn = { label: string; data: [number, number][]; borderColor: unknown; backgroundColor: unknown };
const drawn = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __powerLaw: Handle }).__powerLaw.chart.data.datasets.map((d) => ({ label: d.label!, data: d.data.map((p) => [p.x, p.y]), borderColor: d.borderColor, backgroundColor: d.backgroundColor })),
  ) as Promise<Drawn[]>;
const byLabel = (all: Drawn[], label: string) => all.find((d) => d.label === label);

test('the three lines are solid over the fitted range and dashed outside it', async ({ page }) => {
  const data = await open(page);
  const firstFit = Math.min(...data.extremes.filter((e) => e.status !== 'excluded').map((e) => tAt(e.date)));
  const last = data.prices.at(-1)![0];
  const probes = [firstFit - 30, (firstFit + last) / 2, last + 30];
  const dashes = await page.evaluate((xs) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    return ['Top line', 'Fair price', 'Bottom line'].map((label) => {
      const ds = chart.data.datasets.find((d) => d.label === label)!;
      return xs.map((x) => ds.segment!.borderDash!({ p1: { parsed: { x } } }) ?? null);
    });
  }, probes);
  for (const row of dashes) expect(row).toEqual([[6, 4], null, [6, 4]]);
});

test('confirmed extremes are filled, provisional and projected ones hollow, excluded ones drawn where they fell', async ({ page }) => {
  const data = await open(page);
  const all = await drawn(page);
  for (const label of ['Cycle top', 'Cycle bottom', 'Excluded', 'Breach']) {
    const d = byLabel(all, label)!;
    expect(d.backgroundColor, `${label} is filled`).toBe(d.borderColor);
  }
  for (const label of ['Provisional low', 'Projected top', 'Projected bottom']) {
    expect(byLabel(all, label)!.backgroundColor, `${label} is hollow`).toBe('rgba(0,0,0,0)');
  }
  const excluded = data.extremes.filter((e) => e.status === 'excluded').map((e) => [tAt(e.date), e.price]);
  expect(excluded.length).toBeGreaterThan(0);
  expect(byLabel(all, 'Excluded')!.data).toEqual(excluded);
});

test('a breach marks the first close above the top line in each halving cycle, from 2013', async ({ page }) => {
  const data = await open(page);
  const { top } = bands(data.params);
  const from = tAt('2013-01-01');
  const edges = [-Infinity, ...data.halvings, Infinity];
  const want = edges.slice(1).flatMap((end, k) => {
    const hit = data.prices.find(([t, close]) => t >= from && t >= edges[k]! && t < end && close > top(t));
    return hit ? [hit] : [];
  });
  expect(want.length).toBeGreaterThan(0);
  expect(byLabel(await drawn(page), 'Breach')!.data).toEqual(want);
});

// Fair moves all three lines (the bands are offsets from it); each gap term moves only its own line.
const MOVES = { nFair: ['Top line', 'Fair price', 'Bottom line'], AFair: ['Top line', 'Fair price', 'Bottom line'], topP: ['Top line'], topC: ['Top line'], botP: ['Bottom line'], botC: ['Bottom line'] } as const;

test('each of the six params moves exactly the lines it belongs to', async ({ page }) => {
  const data = await open(page);
  const lines = async () => Object.fromEntries((await drawn(page)).filter((d) => ['Top line', 'Fair price', 'Bottom line'].includes(d.label)).map((d) => [d.label, d.data]));
  const before = await lines();
  const form = page.getByRole('form', { name: 'Model settings' });
  for (const [key, moved] of Object.entries(MOVES)) {
    await form.locator(`input[name=${key}]`).fill(String(data.params[key as keyof typeof MOVES] * 1.05));
    const after = await lines();
    const changed = Object.keys(before).filter((l) => JSON.stringify(after[l]) !== JSON.stringify(before[l]));
    expect(changed.sort(), key).toEqual([...moved].sort());
    await page.getByRole('button', { name: 'Reset' }).click();
  }
});

// The axes take the theme's muted colour, and follow the device's scheme live while the theme is System.
test('axis ticks use the theme muted colour, in each scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page);
  const tickColour = () =>
    page.evaluate(() => {
      const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
      return chart.options.scales.x!.ticks.color;
    });
  const muted = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--muted').trim());
  const light = await muted();
  expect(await tickColour()).toBe(light);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(muted).not.toBe(light);
  expect(await tickColour()).toBe(await muted());
});
