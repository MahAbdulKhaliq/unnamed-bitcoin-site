// FORCE_FAIL makes named data sources fail on purpose, to rehearse the documented failure paths (DESIGN, "Failure paths").
import type { Http } from './sources/http.ts';
import type { PriceSourcesIO } from './steps/update-prices.ts';

const SOURCES = ['coinmetrics', 'bitstamp', 'mempool'] as const;
type Source = (typeof SOURCES)[number];

/** Parses FORCE_FAIL: empty, or a comma-separated list of `coinmetrics`, `bitstamp`, `mempool`. Anything else is an error. */
export function parseForceFail(value: string | undefined): Set<Source> {
  const names = (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const bad = names.filter((n) => !(SOURCES as readonly string[]).includes(n));
  if (bad.length) throw new Error(`FORCE_FAIL: unknown source ${bad.join(', ')} (use ${SOURCES.join(', ')})`);
  return new Set(names as Source[]);
}

/** The same sources, with each one named in `failing` rejecting as an outage would. */
export function withForcedFailures(io: PriceSourcesIO, failing: ReadonlySet<Source>): PriceSourcesIO {
  const fail = (name: Source) => Promise.reject(new Error(`${name} forced to fail (FORCE_FAIL)`));
  return {
    coinmetrics: (today) => (failing.has('coinmetrics') ? fail('coinmetrics') : io.coinmetrics(today)),
    bitstamp: (from, today) => (failing.has('bitstamp') ? fail('bitstamp') : io.bitstamp(from, today)),
  };
}

/** The halvings source (mempool.space), failing every request when `mempool` is named. */
export function httpWithForcedFailures(http: Http, failing: ReadonlySet<Source>): Http {
  if (!failing.has('mempool')) return http;
  const fail = () => Promise.reject(new Error('mempool forced to fail (FORCE_FAIL)'));
  return { json: fail, text: fail };
}
