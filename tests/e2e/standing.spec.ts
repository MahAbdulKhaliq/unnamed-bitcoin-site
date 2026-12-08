// "Where Bitcoin stands" on the power-law page. Expected values come from the committed data and the model, never from the page.
import { corsJson, expect, LIVE_API, test, type Page } from './test.ts';
import halvingsJson from '../../data/chain/halvings.json' with { type: 'json' };
import pricesJson from '../../data/prices/btc-usd.json' with { type: 'json' };
import traditional from '../../src/modules/power-law/config/traditional.json' with { type: 'json' };
import { formatDate, formatPrice } from '../../src/lib/chart/format.ts';
import type { BtcHalvings, BtcUsdDaily } from '../../src/lib/data/types.ts';
import { dateOf, parseUtcDate, tOf } from '../../src/lib/time.ts';
import { latestFit } from '../../src/modules/power-law/model/latest.ts';
import { standing, type Share, type Standing } from '../../src/modules/power-law/model/standing.ts';
import type { Params } from '../../src/modules/power-law/model/types.ts';
import { tAtMs } from '../../src/modules/power-law/ui/live.ts';

/** standing() for settings that have a band, where it always returns a result. */
const rank = (...a: Parameters<typeof standing>) => standing(...a)!;

const prices = (pricesJson as BtcUsdDaily).rows;
const halvings = (halvingsJson as BtcHalvings).past.map((h) => parseUtcDate(h.date));
const { params, extremes } = latestFit(prices, halvings, parseUtcDate(prices.at(-1)![0]));
const days = prices.map(([d, c]) => [tOf(parseUtcDate(d)), c] as const);
const last = days.at(-1)!;
const expected = (p: Params, now: { t: number; price: number; source: 'live' | 'close' } = { t: last[0], price: last[1], source: 'close' }) =>
  rank({ days, halvings: halvings.map(tOf), extremes, params: p, now });
const pct = ({ n, count }: Share) => `${count < n ? Math.min((count / n) * 100, 99.9).toFixed(1) : '100.0'}%`;

/** The page's figures, read as text. */
async function read(page: Page) {
  const body = page.locator('#standing-body');
  const rows = async (name: string) =>
    page.locator(`[data-table=${name}] tbody tr`).evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent)));
  return {
    side: await page.locator('#standing-headline').getAttribute('data-standing-headline'),
    headline: await page.locator('#standing-headline').innerText(),
    detail: await body.locator('[data-standing-detail]').innerText(),
    all: await body.locator('[data-standing-all]').innerText(),
    since: (await body.locator('[data-standing-since]').count()) ? await body.locator('[data-standing-since]').innerText() : null,
    extremesTitle: await page.locator('[data-standing-extremes]').innerText(),
    eras: await rows('standing-eras'),
    extremes: await rows('standing-extremes'),
  };
}

/** The "lowest place since" line as the page should word it, or null when there is no such line. */
const sinceText = (s: Standing) => {
  const r = s.record;
  if (!r) return null;
  const below = s.now.side === 'below';
  const oneYear = new Set(r.apart.map((d) => d.slice(0, 4))).size === 1;
  const dates = r.apart.map((d, i) => { const f = formatDate(tOf(d)); return oneYear && i < r.apart.length - 1 ? f.slice(0, f.lastIndexOf(",")) : f; });
  const apart = dates.length > 3 ? `${dates.length} later days` : dates.length === 3 ? `${dates[0]}, ${dates[1]} and ${dates[2]}` : dates.join(' and ');
  if (r.since === null) return `${apart ? `Apart from ${apart}, no` : 'No'} day since ${formatDate(tOf(s.now.from))} sat ${below ? 'lower' : 'higher'} in the band.`;
  const p1 = (x: number) => `${(x * 100).toFixed(1)}%`;
  // As many decimals as it takes for the two places to differ.
  let d = 1;
  while (d < 4 && (s.now.position * 100).toFixed(d) === (r.since.position * 100).toFixed(d)) d++;
  const head = `${apart ? `Apart from ${apart}, today's` : "Today's"} ${(s.now.position * 100).toFixed(d)}% is the ${below ? 'lowest' : 'highest'} place in the band since ${formatDate(tOf(r.since.date))}, when it sat at ${(r.since.position * 100).toFixed(d)}%.`;
  return r.deepest ? `${head} That earlier ${below ? 'low' : 'high'} spell went ${below ? 'down' : 'up'} to ${p1(r.deepest.position)}, on ${formatDate(tOf(r.deepest.date))}.` : head;
};

/** The headline ranks against the last three halving eras, from the halving that opens them. */
const headline = (s: Standing) =>
  `Based on this fit, Bitcoin is currently ${s.now.side === 'below' ? 'worse' : 'better'} than ${pct(s.recent)} of days since the ${s.recent.from.slice(0, 4)} halving.`;

const check = async (page: Page, s: Standing) => {
  const got = await read(page);
  const below = s.now.side === 'below';
  expect(got.side).toBe(s.now.side);
  expect(got.headline).toBe(headline(s));
  expect(got.all).toBe(`Against every day since ${formatDate(tOf(s.all.from))}: ${below ? 'worse' : 'better'} than ${pct(s.all)}.`);
  expect(got.detail).toContain(`${s.now.count.toLocaleString('en-US')} of ${s.now.n.toLocaleString('en-US')} days since ${formatDate(tOf(s.now.from))} sat ${below ? 'higher' : 'lower'} in the band.`);
  expect(got.since).toBe(sinceText(s));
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
  // Independent of standing.ts: the band position written out from the fitted params, so the page is not graded by its own code.
  const at = (t: number, p: number) => {
    const lnFair = Math.log(params.AFair) + params.nFair * Math.log(t);
    const lo = lnFair - params.botC * t ** -params.botP;
    return (Math.log(p) - lo) / (lnFair + params.topC * t ** -params.topP - lo);
  };
  const x = at(last[0], last[1]);
  // The headline counts the days since the third-last halving; the note under the gauge counts every day.
  const opens = tOf(halvings.at(-3)!);
  const recent = days.slice(0, -1).filter(([t]) => t >= opens);
  const higherRecent = recent.filter(([t, p]) => at(t, p) > x).length;
  await expect(page.locator('#standing-headline')).toHaveText(`Based on this fit, Bitcoin is currently worse than ${((higherRecent / recent.length) * 100).toFixed(1)}% of days since the ${halvings.at(-3)!.slice(0, 4)} halving.`);
  const higher = days.slice(0, -1).filter(([t, p]) => at(t, p) > x).length;
  await expect(page.locator('[data-standing-all]')).toContainText(`worse than ${((higher / (days.length - 1)) * 100).toFixed(1)}%.`);
  const got = await check(page, s);
  expect(got.detail).toContain(`At ${formatPrice(last[1])} (the ${formatDate(last[0])} close)`);
  expect(got.extremes.length).toBeGreaterThanOrEqual(3);
  // Independent of standing.ts: the record's day sat lower than today, and every day after it up to the first of the
  // days set apart sat no lower, for a year or more. The deepest day is the lowest of the lower days running back from
  // it with no year-long gap.
  if (s.record?.since) {
    const ts = tOf(s.record.since.date);
    const end = s.record.apart.length ? tOf(s.record.apart[0]!) : last[0];
    expect(s.record.since.position).toBeCloseTo(at(ts, days.find(([t]) => t === ts)![1]), 12);
    expect(s.record.since.position).toBeLessThan(x);
    expect(days.filter(([t, p]) => t > ts && t < end && at(t, p) < x)).toEqual([]);
    expect(end - ts).toBeGreaterThanOrEqual(365);
    expect(days.slice(0, -1).filter(([t, p]) => t >= end && at(t, p) < x).length).toBe(s.record.apart.length);
    const lower = days.filter(([t, p]) => t <= ts && at(t, p) < x);
    let k = lower.length - 1;
    while (k > 0 && lower[k]![0] - lower[k - 1]![0] < 365) k--;
    const spell = lower.slice(k).map(([t, p]) => ({ t, x: at(t, p) }));
    const deepest = spell.reduce((a, b) => (b.x < a.x ? b : a));
    if (deepest.t === ts) expect(s.record.deepest).toBeNull();
    else expect([s.record.deepest!.date, s.record.deepest!.position]).toEqual([dateOf(deepest.t), expect.closeTo(deepest.x, 12)]);
  }
});

test('the figures follow the settings: a lower fair line puts today above fair, ranked against cycle tops', async ({ page }) => {
  await page.goto('/power-law/');
  const before = await read(page);
  const nFair = page.locator('input[name=nFair]');
  await nFair.fill('4.3');
  const s = expected({ ...params, nFair: 4.3 });
  expect(s.now.side).toBe('above');
  await expect(page.locator('#standing-headline')).toHaveAttribute('data-standing-headline', 'above');
  const got = await check(page, s);
  expect(got.headline).not.toBe(before.headline);
  // Back to the latest fit: the original figures return.
  await page.getByRole('button', { name: 'Reset' }).click();
  await check(page, expected(params));
});

test('the old Percentile page sends readers to this section', async ({ page }) => {
  await page.goto('/percentile/');
  await page.waitForURL(/\/power-law\//);
  await expect(page.locator('#standing-headline')).not.toBeEmpty();
  // The settings write the URL on load: the fragment must survive that, and the section must be on screen.
  await page.waitForTimeout(500);
  expect(new URL(page.url()).hash).toBe('#standing');
  await expect(page.locator('#standing-h')).toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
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

test('settings with no band say so instead of showing NaN or Infinity', async ({ page }) => {
  await page.goto('/power-law/');
  await page.locator('input[name=topC]').fill('-1');
  await expect(page.locator('#standing-headline')).toHaveText('No ranking with these settings: the top and bottom lines must sit either side of a positive fair price, at prices a computer can hold.');
  await expect(page.locator('#standing-headline')).toHaveAttribute('data-standing-headline', 'none');
  await expect(page.locator('#standing-body')).toBeEmpty();
  await expect(page.locator('#standing-eras')).toBeEmpty();
  await expect(page.locator('#standing-extremes')).toBeEmpty();
  await expect(page.locator('#standing-gauge')).toBeHidden();
  await expect(page.locator('#standing')).not.toContainText(/NaN|Infinity/);
  await expect(page.getByRole('navigation', { name: 'Sections' })).toContainText('no ranking');
  await page.locator('input[name=topC]').fill(String(params.topC));
  await check(page, expected(params));
});

test("the gauge's tick sits at today's place in the band", async ({ page }) => {
  await page.goto('/power-law/');
  const s = expected(params);
  const gauge = page.locator('#standing-gauge');
  await expect(gauge).toBeVisible();
  expect(Number(await gauge.getAttribute('data-position'))).toBeCloseTo(s.now.position, 12);
  const [bar, tick] = await Promise.all([gauge.locator('.gauge-bar').boundingBox(), gauge.locator('.gauge-tick').boundingBox()]);
  const at = (tick!.x + tick!.width / 2 - bar!.x) / bar!.width;
  expect(Math.abs(at - Math.min(1, Math.max(0, s.now.position)))).toBeLessThan(0.01);
  await expect(gauge).toHaveAttribute('aria-label', new RegExp(`Today sits at ${(s.now.position * 100).toFixed(1)}% of the band`));
});

test('the section index links to every panel and its figures follow the readout and settings', async ({ page }) => {
  await page.goto('/power-law/');
  const index = page.getByRole('navigation', { name: 'Sections' });
  for (const href of await index.getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')!))) {
    if (href.startsWith('#')) await expect(page.locator(href), href).toHaveClass(/panel/);
  }
  const share = async () => (await page.locator('#standing-headline [data-share]').innerText());
  const verb = (x: Standing) => (x.now.side === 'below' ? 'worse' : 'better');
  await expect(index.locator('[data-index=standing]')).toHaveText(`${verb(expected(params))} than ${await share()}`);
  await expect(index.locator('[data-index=settings]')).toHaveText('Personal (latest fit)');
  await page.locator('select[name=preset]').selectOption('traditional');
  await expect(index.locator('[data-index=settings]')).toHaveText('Traditional');
  const p = expected(traditional.params as Params);
  await expect(index.locator('[data-index=standing]')).toHaveText(`${verb(p)} than ${pct(p.recent)}`);
  await expect(index.locator('[data-index=eras]')).toHaveText(`${p.eras.length} eras`);
  await expect(index.locator('[data-index=cycles]')).toHaveText(`${p.extremes.length} ranked`);
  await expect(index.locator('[data-index-label=cycles]')).toHaveText(p.now.side === 'below' ? 'Cycle bottoms' : 'Cycle tops');
});

test('only the headline is a live region, and an unchanged figure is not rewritten', async ({ page }) => {
  await page.goto('/power-law/');
  await expect(page.locator('#standing-headline')).toHaveAttribute('aria-live', 'polite');
  await expect(page.locator('#standing-body')).not.toHaveAttribute('aria-live', /.*/);
  // Re-run the same settings: the headline's text node must be the same one, so a screen reader hears nothing.
  const same = await page.evaluate(async () => {
    const h = document.getElementById('standing-headline')!;
    const before = h.firstChild;
    const input = document.querySelector<HTMLInputElement>('input[name=nFair]')!;
    input.value = input.value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => requestAnimationFrame(r));
    return h.firstChild === before;
  });
  expect(same).toBe(true);
});

test('extreme typed settings keep the chart drawn and the readout free of NaN', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // A fair coefficient this small once threw from the price axis labels and left the canvas blank.
  await page.goto('/power-law/?AFair=1e-300');
  await page.waitForFunction(() => (window as unknown as { __powerLaw?: unknown }).__powerLaw);
  const painted = await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('#chart canvas')!;
    const px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i]! > 0) n++;
    return n;
  });
  expect(painted).toBeGreaterThan(1000);
  await expect(page.locator('#standing')).not.toContainText(/NaN|Infinity/);
  // A bottom exponent that sends the bottom line to 0 gives no ranking rather than NaN%.
  await page.goto('/power-law/?botP=-5');
  await expect(page.locator('#standing-headline')).toHaveAttribute('data-standing-headline', 'none');
  await expect(page.locator('#standing')).not.toContainText(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('the Traditional preset is ranked on its own lines, and a few recent days lower still give the since line', async ({ page }) => {
  await page.goto('/power-law/');
  await page.locator('select[name=preset]').selectOption('traditional');
  const s = expected(traditional.params as Params);
  await expect(page.locator('#standing-headline')).toHaveText(headline(s));
  await check(page, s);
});
