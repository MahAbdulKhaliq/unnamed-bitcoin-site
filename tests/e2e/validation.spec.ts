// 4.5: the info panel and /power-law/validation/ render their numbers from the data files.
import { readFileSync } from 'node:fs';
import { expect, test } from './test.ts';
import { formatPrice } from '../../src/lib/chart/format.ts';
import type { ValidationReport } from '../../src/modules/power-law/model/validation.ts';
import { factorFromLog, pctFromLog, signedDays } from '../../src/modules/power-law/ui/reportFormat.ts';

const read = <T,>(rel: string) => JSON.parse(readFileSync(new URL(`../../data/${rel}`, import.meta.url), 'utf8')) as T;
const report = read<ValidationReport & { modelAsOf: string }>('modules/power-law/validation.json');
const prices = read<{ rows: [string, number][] }>('prices/btc-usd.json').rows;
const anchors = Object.keys(report.anchors) as (keyof ValidationReport['anchors'])[];

test('the info panel gives the fit and data dates, the walk-forward summary, and links the report', async ({ page }) => {
  await page.goto('/power-law/');
  const info = page.locator('#fit-info');
  await expect(info.locator('[data-fit-as-of]')).toHaveText(report.modelAsOf);
  await expect(info.locator('[data-data-to]')).toHaveText(prices.at(-1)![0]);
  await expect(info.locator('[data-walk-bottom]')).toHaveText(factorFromLog(report.bottom.walkForward.summary.latest.meanAbsLogError));
  await expect(info.locator('[data-walk-top]')).toHaveText(factorFromLog(report.top.walkForward.summary.meanAbsLogError));
  await expect(page.getByText('The lines describe past prices and are not a forecast.')).toBeVisible();
  await expect(page.getByText(/low \(\$[\d,]+, daily close\) is provisional/)).toBeVisible();
  await info.getByRole('link', { name: 'How well the lines hold out of sample' }).click();
  await expect(page).toHaveURL(/\/power-law\/validation\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How well the lines hold out of sample');
});

test('every fold and summary in validation.json is on the report page', async ({ page }) => {
  await page.goto('/power-law/validation/');
  await expect(page.locator('.lede')).toContainText(`as of ${report.modelAsOf}`);
  for (const key of ['walkForward', 'leaveOneCycleOut'] as const) {
    const section = page.locator(`section[data-scheme=${key}]`);

    const bottom = section.locator('table[data-table=bottom]');
    await expect(bottom.locator('tbody tr')).toHaveCount(report.bottom[key].folds.length);
    for (const f of report.bottom[key].folds) {
      const row = bottom.locator(`tbody tr[data-cycle="${f.cycle}"]`);
      await expect(row.locator('td').nth(1)).toHaveText(f.date);
      await expect(row.locator('td').nth(3)).toHaveText(formatPrice(f.actual));
      for (const a of anchors) await expect(row.locator(`td[data-anchor="${a}"]`)).toHaveText(pctFromLog(f.logError[a]));
    }
    for (const a of anchors) await expect(bottom.locator(`tfoot td[data-anchor="${a}"]`)).toHaveText(factorFromLog(report.bottom[key].summary[a].meanAbsLogError));

    const top = section.locator('table[data-table=top]');
    await expect(top.locator('tbody tr')).toHaveCount(report.top[key].folds.length);
    for (const f of report.top[key].folds) {
      const cells = top.locator(`tbody tr[data-date="${f.date}"] td`);
      await expect(cells.nth(3)).toHaveText(formatPrice(f.actual));
      await expect(cells.nth(4)).toHaveText(formatPrice(f.line));
      await expect(cells.nth(5)).toHaveText(pctFromLog(f.logError));
    }
    await expect(top.locator('tfoot td').last()).toHaveText(factorFromLog(report.top[key].summary.meanAbsLogError));

    const dates = section.locator('table[data-table=dates]');
    await expect(dates.locator('tbody tr')).toHaveCount(report.dates[key].folds.length);
    for (const f of report.dates[key].folds) {
      const cells = dates.locator(`tbody tr[data-cycle="${f.cycle}"][data-kind="${f.kind}"] td`);
      await expect(cells.nth(2)).toHaveText(f.actual);
      await expect(cells.nth(3)).toHaveText(f.predicted);
      await expect(cells.nth(5)).toHaveText(signedDays(f.errorDays));
      await expect(cells.nth(6)).toHaveText(f.inRange ? 'yes' : 'no');
    }

    for (const k of [...report.bottom[key].skipped, ...report.top[key].skipped]) await expect(section.locator('[data-skipped]')).toContainText(`cycle ${k.cycle} (${k.reason})`);
  }
});

test('each scheme is a numbered panel whose header gives its typical misses', async ({ page }) => {
  await page.goto('/power-law/validation/');
  const panels = [
    { key: 'walkForward', n: '§1', title: 'Walk-forward' },
    { key: 'leaveOneCycleOut', n: '§2', title: 'Leave one cycle out' },
  ] as const;
  await expect(page.locator('section.panel[data-scheme]')).toHaveCount(panels.length);
  for (const { key, n, title } of panels) {
    const panel = page.locator(`section.panel[data-scheme=${key}]`);
    await expect(panel.locator('.panel-head .sec')).toHaveText(n);
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText(title);
    await expect(page.getByRole('region', { name: title })).toHaveAttribute('data-scheme', key);
    const bottom = factorFromLog(report.bottom[key].summary.latest.meanAbsLogError);
    const top = factorFromLog(report.top[key].summary.meanAbsLogError);
    await expect(panel.locator('[data-scheme-summary]')).toHaveText(`Typical miss: bottom ${bottom}, top ${top}`);
  }
});
