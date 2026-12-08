// Shared handles for driving the power-law page: its embedded data, the chart test hook, and pixel/date conversion.
import type { Page } from '@playwright/test';
import { parseUtcDate, tOf } from '../../src/lib/time.ts';
import type { Extreme, Params } from '../../src/modules/power-law/model/types.ts';

export interface PageData { params: Params; prototype: Params; prices: [number, number][]; halvings: number[]; extremes: Extreme[] }
export const tAt = (d: string) => tOf(parseUtcDate(d));

type Scale = {
  getPixelForValue(v: number): number;
  getValueForPixel(p: number): number;
  ticks: { value: number; label: unknown }[];
  ctx: CanvasRenderingContext2D;
  getLabelItems(): { font: { string: string } }[];
};
export type Handle = {
  chart: {
    canvas: HTMLCanvasElement;
    width: number;
    scales: Record<string, Scale>;
    chartArea: { top: number; bottom: number; left: number; right: number };
    options: { scales: Record<string, { ticks: { color: string } }> };
    data: {
      datasets: {
        label?: string;
        fill?: unknown;
        borderDash?: unknown;
        borderColor?: unknown;
        backgroundColor?: unknown;
        segment?: { borderDash?: (ctx: { p1: { parsed: { x: number } } }) => number[] | undefined };
        data: { x: number; y: number }[];
      }[];
    };
  };
  colourOn(t: number): string;
  labels(): { id: string; text: string; x: number; y: number; w: number; h: number }[];
  range(): { x: [number, number]; y: [number, number] };
  setRange(r: { x: [number, number]; y: [number, number] | null } | null): void;
  resetZoom(): void;
  zoomed(): boolean;
  candlesShown(): boolean;
  candlePeriod(): 'day' | 'week' | 'month' | null;
  tags(): { id: string; value: number; text: string; y: number; color: string }[];
  guide(): { value: number; color: string } | null;
  crosshair(): { date: string; price: string } | null;
  halvings(): number[];
};

/** Opens a power-law URL and waits for the chart; `params` is the latest fit, `prototype` the preset's. */
export async function open(page: Page, width = 1280, path = '/power-law/'): Promise<PageData> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  await page.waitForFunction(() => 'chart' in ((window as { __powerLaw?: object }).__powerLaw ?? {}));
  const raw = JSON.parse((await page.locator('#pl-data').textContent())!) as Omit<PageData, 'params' | 'prototype'> & { presets: Record<'latest' | 'prototype' | 'traditional', { params: Params }> };
  return { ...raw, params: raw.presets.latest.params, prototype: raw.presets.prototype.params };
}

/**
 * Client-space pixel of day t on the x axis, and the plot's vertical middle. Scrolls the chart into view first:
 * a tap outside the viewport hits nothing (on CI's Linux fonts the 375 px legend pushes the chart below the fold).
 */
export const pixelOf = async (page: Page, t: number) => {
  await page.locator('.wrap').scrollIntoViewIfNeeded();
  return page.evaluate((t) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    const r = chart.canvas.getBoundingClientRect();
    return { x: r.left + chart.scales.x!.getPixelForValue(t), y: r.top + (chart.chartArea.top + chart.chartArea.bottom) / 2 };
  }, t);
};

/** Client-space pixel of the point (t, price), for pointing at a marker. */
export const pointOf = async (page: Page, t: number, price: number) => {
  await page.locator('.wrap').scrollIntoViewIfNeeded();
  return page.evaluate(([t, price]) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    const r = chart.canvas.getBoundingClientRect();
    return { x: r.left + chart.scales.x!.getPixelForValue(t), y: r.top + chart.scales.y!.getPixelForValue(price) };
  }, [t, price] as const);
};

/** The day at client-space pixel x. */
export const dayAt = (page: Page, x: number) =>
  page.evaluate((x) => {
    const { chart } = (window as unknown as { __powerLaw: Handle }).__powerLaw;
    return chart.scales.x!.getValueForPixel(x - chart.canvas.getBoundingClientRect().left);
  }, x);

export const tOfTitle = (title: string) => Math.round((Date.parse(`${title} UTC`) - Date.parse('2009-01-03T00:00:00Z')) / 86_400_000);

/** Title and rows of the tooltip; a row's value is a price or a "$a–$b" range. */
export function parseTip(text: string) {
  const [title, ...lines] = text.split('\n').map((s) => s.trim()).filter(Boolean);
  const rows = lines.map((l) => /^(.+?): (\$[\d,.]+(?:–\$[\d,.]+)?)$/.exec(l)!).map((m) => ({ label: m[1]!, raw: m[2]!, value: Number(m[2]!.slice(1).split('–')[0]!.replace(/,/g, '')) }));
  return { title: title!, rows };
}

/** The datasets the chart currently draws, by label. */
export const datasets = (page: Page) =>
  page.evaluate(() => (window as unknown as { __powerLaw: Handle }).__powerLaw.chart.data.datasets.map((d) => ({ label: d.label!, fill: d.fill, dash: d.borderDash, data: d.data.map((p) => [p.x, p.y]) })));
