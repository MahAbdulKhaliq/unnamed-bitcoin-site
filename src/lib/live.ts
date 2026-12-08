// Live prices in the browser, with no redeploy: Coin Metrics' community API (the site's close source) answers pages
// directly. New daily closes after the committed data, and the latest one-minute reference rate, polled while the
// tab is visible. Every page shows the live price in the top bar; the power-law page also draws it.
import { addDays, GENESIS, parseUtcDate, tOf } from './time.ts';

const API = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics';
/** Daily closes dated after `lastDate` (a close is dated by its UTC day, as in the pipeline). */
export const closesUrl = (lastDate: string) => `${API}?assets=btc&metrics=PriceUSD&frequency=1d&page_size=100&start_time=${addDays(parseUtcDate(lastDate), 1)}`;
/** The latest one-minute reference rate. */
export const RATE_URL = `${API}?assets=btc&metrics=ReferenceRateUSD&frequency=1m&page_size=1&paging_from=end`;

export interface LiveState {
  /** Closes after the committed data, oldest first. */
  closes: [string, number][];
  /** The latest reference rate and its time (ms since the epoch). */
  rate: { at: number; price: number } | null;
  /** When this check finished (ms since the epoch). */
  checkedAt: number;
  /** False when either request failed; what did arrive is still used. */
  ok: boolean;
  /** Whether the closes request answered; when it did not, `closes` is empty and says nothing new. */
  closesOk: boolean;
}

type Rows = { data?: { time?: string; [metric: string]: string | undefined }[] };
export const positive = (s: string | undefined) => {
  const v = Number(s);
  return Number.isFinite(v) && v > 0 ? v : null;
};

export function parseCloses(body: Rows, lastDate: string): [string, number][] {
  const out: [string, number][] = [];
  for (const r of body.data ?? []) {
    const date = r.time?.slice(0, 10);
    const v = positive(r.PriceUSD);
    if (date && v !== null && date > lastDate) out.push([date, v]);
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

export function parseRate(body: Rows): LiveState['rate'] {
  const r = body.data?.at(-1);
  const at = r?.time ? Date.parse(r.time) : NaN;
  const price = positive(r?.ReferenceRateUSD);
  return Number.isFinite(at) && price !== null ? { at, price } : null;
}

/** One check: both requests, each allowed to fail on its own. */
export async function checkLive(lastDate: string, fetchFn: typeof fetch = fetch, now: () => number = Date.now): Promise<LiveState> {
  const get = async (url: string) => {
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Rows;
  };
  // Parsing inside each request, so an answer of the wrong shape counts as that request failing.
  const [closes, rate] = await Promise.allSettled([get(closesUrl(lastDate)).then((b) => parseCloses(b, lastDate)), get(RATE_URL).then(parseRate)]);
  return {
    closes: closes.status === 'fulfilled' ? closes.value : [],
    rate: rate.status === 'fulfilled' ? rate.value : null,
    checkedAt: now(),
    ok: closes.status === 'fulfilled' && rate.status === 'fulfilled',
    closesOk: closes.status === 'fulfilled',
  };
}

/** Fractional t (days since 2009-01-03) of a moment, for the live point. */
export const tAtMs = (ms: number) => tOf(GENESIS) + (ms - Date.parse(`${GENESIS}T00:00:00Z`)) / 86_400_000;

/**
 * Checks now and then every `everyMs` while the tab is visible; after a failed check the wait doubles, up to
 * 10 minutes. Returns a stop function.
 */
export function startLive(opts: { lastDate: string; onUpdate: (s: LiveState) => void; everyMs?: number; fetchFn?: typeof fetch; doc?: Document }) {
  const every = opts.everyMs ?? 60_000;
  const doc = opts.doc ?? document;
  let wait = every;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** A check in flight: hiding and showing the tab meanwhile must not start a second chain of checks. */
  let running = false;
  let stopped = false;
  const run = async () => {
    timer = undefined;
    running = true;
    const s = await checkLive(opts.lastDate, opts.fetchFn);
    running = false;
    if (stopped) return;
    wait = s.ok ? every : Math.min(wait * 2, 600_000);
    if (doc.visibilityState === 'visible' && timer === undefined) timer = setTimeout(run, wait);
    // The next check is already scheduled, so a page that fails to draw one result still gets the next.
    try {
      opts.onUpdate(s);
    } catch (e) {
      console.error(e);
    }
  };
  const onVisibility = () => {
    if (doc.visibilityState === 'visible' && timer === undefined && !running) void run();
    else if (doc.visibilityState !== 'visible' && timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  doc.addEventListener('visibilitychange', onVisibility);
  if (doc.visibilityState === 'visible') void run();
  return () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
    doc.removeEventListener('visibilitychange', onVisibility);
  };
}

interface Feed {
  latest: LiveState | null;
  listeners: Set<(s: LiveState) => void>;
}
/** The page's one feed: the first subscriber starts it, and a later one gets the latest check at once. */
let feed: Feed | undefined;

/**
 * Calls `onUpdate` with every check of the page's live feed. `lastDate` is the build's last close, the same for every
 * subscriber on a page. A check whose closes request failed carries the closes an earlier check fetched. A subscriber
 * that throws does not keep the check from the others.
 */
export function onLive(lastDate: string, onUpdate: (s: LiveState) => void) {
  if (!feed) {
    const f: Feed = { latest: null, listeners: new Set() };
    feed = f;
    startLive({
      lastDate,
      onUpdate: (got) => {
        const s = got.closesOk ? got : { ...got, closes: f.latest?.closes ?? [] };
        f.latest = s;
        for (const l of f.listeners) {
          try {
            l(s);
          } catch (e) {
            console.error(e);
          }
        }
      },
    });
  }
  feed.listeners.add(onUpdate);
  if (feed.latest) onUpdate(feed.latest);
}
