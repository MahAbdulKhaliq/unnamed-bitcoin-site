// Local-only source. ChartInspect's terms allow personal use and forbid redistribution, so its output lives in the
// gitignored data/private/ and nothing on the site may read it (DESIGN.md, "ChartInspect").
import { join } from 'node:path';
import type { UtcDate } from '../../src/lib/time.ts';

export const CHARTINSPECT_API = 'https://chartinspect.com/api/v1';

export interface ChartInspectFile {
  source: 'chartinspect';
  metric: string;
  from: UtcDate;
  to: UtcDate;
  fetchedAt: string;
  /** Rows exactly as the API returned them; their fields vary by metric. */
  rows: unknown[];
}

interface Request {
  key: string | undefined;
  metric: string;
  from: UtcDate;
  to: UtcDate;
  fetch?: typeof fetch;
  now?: Date;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const privatePath = (dataDir: string, metric: string): string => join(dataDir, 'private', 'chartinspect', `${metric}.json`);

/** One daily on-chain metric for bitcoin over [from, to]. The key travels only in the x-api-key header. */
export async function fetchChartInspect({ key, metric, from, to, fetch: doFetch = fetch, now = new Date() }: Request): Promise<ChartInspectFile> {
  if (!key) throw new Error('CHARTINSPECT_API_KEY is not set; put it in .env');
  if (!SLUG.test(metric)) throw new Error(`chartinspect: metric must be a slug like mvrv-z-score, got "${metric}"`);
  const query = new URLSearchParams({ chain: 'bitcoin', startDate: from, endDate: to, dataResolution: '1d', limit: '10000' });
  const res = await doFetch(`${CHARTINSPECT_API}/onchain/${metric}?${query}`, { headers: { 'x-api-key': key, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`chartinspect: HTTP ${res.status} for ${metric}`);
  const body = (await res.json()) as { success?: unknown; data?: unknown };
  if (body.success !== true || !Array.isArray(body.data)) throw new Error(`chartinspect: unexpected response for ${metric}`);
  return { source: 'chartinspect', metric, from, to, fetchedAt: now.toISOString(), rows: body.data };
}
