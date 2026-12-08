// Motion with animations on: the home entrance and deep field, animated accordions, the panel. Each ends on the
// same state as with motion off.
import { expect, test } from './test.ts';

test.use({ reducedMotion: 'no-preference' });

test('home: the lines draw in, the share counts up to its value, and today lands', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => (window as unknown as { __field: { drawn(): number } }).__field.drawn())).toBeLessThan(1);
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'on');
  const share = page.locator('[data-home-share]');
  const final = (await share.getAttribute('data-count'))!;
  await expect(share).toHaveText(final, { timeout: 5000 });
  // The chart in the field draws itself in, from part-way to fully drawn, the dot landed and its pulse done.
  const drawn = () => page.evaluate(() => (window as unknown as { __field: { drawn(): number } }).__field.drawn());
  await expect.poll(drawn, { timeout: 6000 }).toBe(1);
});

test('home: the deep field animates while in view and stops when scrolled away or switched off', async ({ page }) => {
  await page.goto('/');
  const field = page.locator('[data-field]');
  await expect(field).toHaveAttribute('data-running', 'true');
  const frames = () => page.evaluate(() => (window as unknown as { __field: { frames(): number } }).__field.frames());
  const a = await frames();
  await page.waitForTimeout(300);
  expect(await frames()).toBeGreaterThan(a + 5);
  // Something is painted: the canvas is not blank.
  const painted = await field.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
    return n;
  });
  expect(painted).toBeGreaterThan(1000);
  // Out of view, the loop stops.
  await page.evaluate(() => {
    document.body.append(Object.assign(document.createElement('div'), { style: 'height:3000px' }));
    scrollTo(0, document.body.scrollHeight);
  });
  await expect(field).toHaveAttribute('data-running', 'false');
  const b = await frames();
  await page.waitForTimeout(300);
  expect(await frames()).toBe(b);
  // Back in view, then animations off: still.
  await page.evaluate(() => scrollTo(0, 0));
  await expect(field).toHaveAttribute('data-running', 'true');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('switch', { name: /Animations/ }).click();
  await expect(field).toHaveAttribute('data-running', 'false');
});

test('an accordion animates its height and ends hidden, and reverses if toggled mid-way', async ({ page }) => {
  await page.goto('/power-law/');
  const button = page.locator('#notes h2 button');
  const body = page.locator(`#${await button.getAttribute('aria-controls')}`);
  const full = (await body.boundingBox())!.height;
  await button.click();
  await page.waitForTimeout(120);
  const mid = (await body.boundingBox())?.height ?? 0;
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(full);
  // The padding closes with the height, so it does not sit at its padding and then snap shut.
  await page.waitForTimeout(150);
  expect((await body.boundingBox())?.height ?? 0).toBeLessThan(12);
  await expect(body).toBeHidden();
  // Open, and close again before it finishes: it ends closed.
  await button.click();
  await page.waitForTimeout(100);
  await button.click();
  await expect(body).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.click();
  await expect(body).toBeVisible();
  await expect.poll(async () => (await body.boundingBox())!.height).toBeCloseTo(full, 0);
});

test('the settings panel opens with motion and ends fully shown', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Settings' });
  await expect(panel).toBeVisible();
  await expect.poll(() => panel.evaluate((p) => getComputedStyle(p).opacity)).toBe('1');
});

test('Enlarge and Shrink run as a view transition and end on the right layout, even when clicked twice quickly', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/power-law/');
  const enlarge = page.locator('#enlarge');
  const chartBox = page.locator('#bands');
  const narrow = (await chartBox.boundingBox())!.width;
  await enlarge.click();
  // While it runs the page carries the transition's class, so the panels have their names.
  await expect(page.locator('html')).toHaveClass(/pl-enlarge/);
  await expect(page.locator('html')).not.toHaveClass(/pl-enlarge/, { timeout: 3000 });
  await expect(enlarge).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#standing')).toBeHidden();
  expect((await chartBox.boundingBox())!.width).toBeGreaterThan(narrow + 300);
  // Twice in a row: it ends enlarged again, with the class gone and the layout matching the button.
  await enlarge.click();
  await enlarge.click();
  await expect(page.locator('html')).not.toHaveClass(/pl-enlarge/, { timeout: 3000 });
  await expect(enlarge).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#standing')).toBeHidden();
  await enlarge.click();
  await expect(page.locator('html')).not.toHaveClass(/pl-enlarge/, { timeout: 3000 });
  await expect(page.locator('#standing')).toBeVisible();
  expect(Math.round((await chartBox.boundingBox())!.width)).toBe(Math.round(narrow));
});

test('About: the timeline draws as it scrolls through the window, and the figures count up to their values', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/about/');
  for (const el of await page.locator('[data-figure]').all()) await expect(el).toHaveText((await el.getAttribute('data-count'))!, { timeout: 4000 });
  const path = page.locator('[data-timeline-path]');
  const offset = () => path.evaluate((p) => parseFloat(getComputedStyle(p).strokeDashoffset));
  const top = await page.locator('[data-timeline]').evaluate((el) => el.getBoundingClientRect().top + scrollY);
  await page.evaluate((y) => scrollTo(0, y), top - 860);
  await expect.poll(offset).toBeGreaterThan(0.5);
  await page.evaluate((y) => scrollTo(0, y), top - 450);
  const mid = await offset();
  expect(mid).toBeGreaterThan(0.05);
  expect(mid).toBeLessThan(0.6);
  await page.evaluate((y) => scrollTo(0, y), top - 100);
  await expect.poll(offset).toBe(0);
});
