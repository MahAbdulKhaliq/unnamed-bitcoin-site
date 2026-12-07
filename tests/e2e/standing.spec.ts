// "Where Bitcoin stands" on the power-law page. Expected values come from the committed data and the model, never from the page.
import { corsJson, expect, LIVE_API, test, type Page } from './test.ts';
import halvingsJson from '../../data/chain/halvings.json' with { type: 'json' };
import pricesJson from '../../data/prices/btc-usd.json' with { type: 'json' };
import { formatDate, formatPrice } from '../../src/lib/chart/format.ts';
import type { BtcHalvings, BtcUsdDaily } from '../../src/lib/data/types.ts';
import { parseUtcDate, tOf } from '../../src/lib/time.ts';
import { latestFit } from '../../src/modules/power-law/model/latest.ts';
import { standing, type Share, type Standing } from '../../src/modules/power-law/model/standing.ts';
import type { Params } from '../../src/modules/power-law/model/types.ts';
import { tAtMs } from '../../src/modules/power-law/ui/live.ts';

const prices = (pricesJson as BtcUsdDaily).rows;
const halvings = (halvingsJson as BtcHalvings).past.map((h) => parseUtcDate(h.date));
const { params, extremes } = latestFit(prices, halvings, parseUtcDate(prices.at(-1)![0]));
const days = prices.map(([d, c]) => [tOf(parseUtcDate(d)), c] as const);
const last = days.at(-1)!;
const expected = (p: Params, now: { t: number; price: number; source: 'live' | 'close' } = { t: last[0], price: last[1], source: 'close' }) =>
  standing({ days, halvings: halvings.map(tOf), extremes, params: p, now });
const pct = ({ n, count }: Share) => `${((count / n) * 100).toFixed(1)}%`;

/** The page's figures, read as text. */
async function read(page: Page) {
  const body = page.locator('#standing-body');
  const rows = async (name: string) =>
    body.locator(`[data-table=${name}] tbody tr`).evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent)));
  return {
    side: await body.locator('[data-standing-headline]').getAttribute('data-standing-headline'),
    headline: await body.locator('[data-standing-headline]').innerText(),
    detail: await body.locator('[data-standing-detail]').innerText(),
    extremesTitle: await body.locator('[data-standing-extremes]').innerText(),
    eras: await rows('standing-eras'),
    extremes: await rows('standing-extremes'),
  };
}

const check = async (page: Page, s: Standing) => {
  const got = await read(page);
  const below = s.now.side === 'below';
  expect(got.side).toBe(s.now.side);
  expect(got.headline).toBe(`Bitcoin is currently ${below ? 'worse' : 'better'} than ${pct(s.now)} of days.`);
  expect(got.detail).toContain(`${s.now.count.toLocaleString('en-US')} of ${s.now.n.toLocaleString('en-US')} days since ${formatDate(tOf(s.now.from))} sat ${below ? 'higher' : 'lower'} in the band.`);
  expect(got.eras).toEqual([...s.eras, s.all].map((e) => [e.label, e.from, e.to, e.n.toLocaleString('en-US'), pct(e)]));
  expect(got.extremesTitle).toBe(`Cycle ${below ? 'bottoms' : 'tops'} on these lines`);
  expect(got.extremes).toEqual(
    s.extremes.map((e) => [e.status === 'provisional' ? `${e.date} (provisional)` : e.date, formatPrice(e.price), `${Math.round(e.position * 100)}%`, pct(e.toNow), pct(e.toThen)]),
  );
  return got;
};

test('the default view ranks the last close on the latest fit, by era and against each cycle bottom', async ({ page }) => {
  await page.goto('/power-law/');
  const s = expected(params);
  expect(s.now.side).toBe('below');
  const got = await check(page, s);
  expect(got.detail).toContain(`At ${formatPrice(last[1])} (the ${formatDate(last[0])} close)`);
  expect(got.extremes.length).toBeGreaterThanOrEqual(3);
});

test('the figures follow the settings: a lower fair line puts today above fair, ranked against cycle tops', async ({ page }) => {
  await page.goto('/power-law/');
  const before = await read(page);
  const nFair = page.locator('input[name=nFair]');
  await nFair.fill('4.3');
  const s = expected({ ...params, nFair: 4.3 });
  expect(s.now.side).toBe('above');
  await expect(page.locator('[data-standing-headline]')).toHaveAttribute('data-standing-headline', 'above');
  const got = await check(page, s);
  expect(got.headline).not.toBe(before.headline);
  // Back to the latest fit: the original figures return.
  await page.getByRole('button', { name: 'Reset' }).click();
  await check(page, expected(params));
});

test('the old Percentile page sends readers to this section', async ({ page }) => {
  await page.goto('/percentile/');
  await expect(page).toHaveURL(/\/power-law\/#standing$/);
  await expect(page.locator('#standing')).toBeVisible();
});

test('a live price newer than the last close is what gets ranked, and the detail says so', async ({ page }) => {
  const nextDay = new Date(Date.parse(`${prices.at(-1)![0]}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const rate = { at: Date.parse(`${nextDay}T22:25:00Z`), price: 30000 };
  await page.clock.setFixedTime(rate.at + 70_000);
  await page.route(LIVE_API, (route) =>
    route.fulfill(corsJson(route.request().url().includes('ReferenceRateUSD') ? { data: [{ time: new Date(rate.at).toISOString(), ReferenceRateUSD: String(rate.price) }] } : { data: [] })),
  );
  await page.goto('/power-law/');
  await expect(page.locator('[data-standing-detail]')).toContainText('live price at');
  const got = await check(page, expected(params, { t: tAtMs(rate.at), price: rate.price, source: 'live' }));
  expect(got.detail).toContain(`At ${formatPrice(rate.price)} (live price at`);
});
