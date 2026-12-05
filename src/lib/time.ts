/** A calendar day in UTC, `YYYY-MM-DD`. Create one with `parseUtcDate` or the helpers below. */
export type UtcDate = string & { readonly __brand: 'UtcDate' };

const DAY_MS = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const toUtcDate = (ms: number): UtcDate => new Date(ms).toISOString().slice(0, 10) as UtcDate;
const msOf = (d: UtcDate): number => Date.parse(`${d}T00:00:00Z`);

export function parseUtcDate(s: string): UtcDate {
  const ms = Date.parse(`${s}T00:00:00Z`);
  if (!ISO_DAY.test(s) || Number.isNaN(ms) || toUtcDate(ms) !== s) {
    throw new RangeError(`Not a UTC calendar date (YYYY-MM-DD): ${JSON.stringify(s)}`);
  }
  return s as UtcDate;
}

/** The model's time origin: the genesis block's UTC date. */
export const GENESIS = parseUtcDate('2009-01-03');

/** Days since GENESIS (the model's `t`). */
export const tOf = (d: UtcDate): number => (msOf(d) - msOf(GENESIS)) / DAY_MS;

/** The UTC date `t` days after GENESIS, rounding fractional days to the nearest day. */
export const dateOf = (t: number): UtcDate => toUtcDate(msOf(GENESIS) + Math.round(t) * DAY_MS);

export const addDays = (d: UtcDate, n: number): UtcDate => toUtcDate(msOf(d) + n * DAY_MS);

export const utcToday = (now: Date = new Date()): UtcDate => toUtcDate(now.getTime());
