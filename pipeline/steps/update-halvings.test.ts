import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { parseUtcDate } from '../../src/lib/time.ts';
import { makeHttp } from '../sources/http.ts';
import { forecastHalvings, updateHalvings, updateHalvingsOrKeep, WINDOW_BLOCKS } from './update-halvings.ts';

const at = (iso: string) => Date.parse(iso) / 1000;
const hashOf = (height: number) => height.toString(16).padStart(64, '0');

describe('forecastHalvings', () => {
  // Anchor exactly 10 minutes per block: block 1,000,000 at 2028-01-01, so 1,050,000 is 50,000 × 600 s later.
  const anchor = { height: 1_000_000, hash: hashOf(1_000_000), timestamp: at('2028-01-01T00:00:00Z') };
  const windowStart = { height: 1_000_000 - WINDOW_BLOCKS, hash: hashOf(1), timestamp: anchor.timestamp - WINDOW_BLOCKS * 600 };

  test('projects the next three halvings at the observed block time', () => {
    const f = forecastHalvings(anchor, windowStart);
    expect(f.blockTimeSeconds).toBe(600);
    expect(f.next.map((n) => [n.height, n.date])).toEqual([
      [1_050_000, '2028-12-13'], // 347.2 days after 2028-01-01 (a leap year)
      [1_260_000, '2032-12-10'], // 1,805.6 days
      [1_470_000, '2036-12-07'], // 3,263.9 days
    ]);
  });

  test('the range is ±3% of the time remaining, at least 7 days', () => {
    const near = forecastHalvings({ ...anchor, height: 1_049_000 }, { ...windowStart, height: 1_049_000 - WINDOW_BLOCKS }).next[0]!;
    expect([near.earliest, near.date, near.latest]).toEqual(['2027-12-31', '2028-01-07', '2028-01-14']); // 6.9 days away → ±7
    const far = forecastHalvings(anchor, windowStart).next[1]!; // 1,805.6 days away → ±54
    expect([far.earliest, far.latest]).toEqual(['2032-10-17', '2033-02-02']);
  });
});

describe('updateHalvings', () => {
  let dir: string;
  let path: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'halvings-'));
    path = join(dir, 'halvings.json');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  /** A fake chain: block h was mined at genesisTs + h × 600 s. Records every URL requested. */
  function chain() {
    const genesisTs = at('2009-01-03T18:15:05Z');
    const calls: string[] = [];
    const respond = (body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body));
    const f = (async (input: string | URL | Request) => {
      const url = String(input);
      calls.push(url);
      let m = url.match(/\/block-height\/(\d+)$/);
      if (m) return respond(hashOf(Number(m[1])));
      m = url.match(/\/block\/([0-9a-f]{64})$/);
      if (m) {
        const height = parseInt(m[1]!, 16);
        return respond({ id: m[1], height, timestamp: genesisTs + height * 600 });
      }
      m = url.match(/\/blocks\/timestamp\/(\d+)$/);
      if (m) {
        const height = Math.floor((Number(m[1]) - genesisTs) / 600);
        return respond({ height, hash: hashOf(height), timestamp: new Date((genesisTs + height * 600) * 1000).toISOString() });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;
    return { http: makeHttp({ fetch: f, sleep: async () => {} }), calls };
  }

  const today = parseUtcDate('2026-12-05');

  test('records every past halving block and a forecast anchored before 00:00 UTC', async () => {
    const { http } = chain();
    const { file } = await updateHalvings({ path, today, now: new Date('2026-12-05T01:17:00Z'), http });
    // At exactly 600 s per block the fake chain is near block 942k by 2026.
    expect(file.past.map((b) => b.height)).toEqual([210_000, 420_000, 630_000, 840_000]);
    expect(file.estimate.anchor.timestamp).toBeLessThanOrEqual(at('2026-12-05T00:00:00Z'));
    expect(file.estimate.next[0]!.height).toBe(1_050_000);
  });

  test('when mempool fails, a recent stored file is kept with a warning; with none, or a week old, the error stands', async () => {
    const down = makeHttp({ fetch: (async () => new Response('down', { status: 503 })) as typeof fetch, retries: 0 });
    await expect(updateHalvingsOrKeep({ path, today, now: new Date(), http: down })).rejects.toThrow(/HTTP 503/);
    await updateHalvings({ path, today, now: new Date('2026-12-05T01:17:00Z'), http: chain().http });
    const bytes = readFileSync(path, 'utf8');
    const r = await updateHalvingsOrKeep({ path, today: parseUtcDate('2026-12-06'), now: new Date('2026-12-06T01:17:00Z'), http: down });
    expect(r.changed).toBe(false);
    expect(r.warning).toMatch(/kept the stored file: .*HTTP 503/);
    expect(readFileSync(path, 'utf8')).toBe(bytes);
    await expect(updateHalvingsOrKeep({ path, today: parseUtcDate('2026-12-13'), now: new Date('2026-12-13T01:17:00Z'), http: down })).rejects.toThrow(/not updated for 8 days \(limit 7\)/);
  });

  test('a same-day re-run fetches no past blocks again and writes nothing', async () => {
    const c = chain();
    await updateHalvings({ path, today, now: new Date('2026-12-05T01:17:00Z'), http: c.http });
    const bytes = readFileSync(path, 'utf8');
    c.calls.length = 0;
    const second = await updateHalvings({ path, today, now: new Date('2026-12-05T07:17:00Z'), http: c.http });
    expect(second.changed).toBe(false);
    expect(readFileSync(path, 'utf8')).toBe(bytes);
    expect(c.calls.filter((u) => /block-height\/(210000|420000|630000|840000)$/.test(u))).toEqual([]);
  });
});
