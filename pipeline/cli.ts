import { fileURLToPath } from 'node:url';
import type { BtcHalvings, BtcUsdDaily } from '../src/lib/data/types.ts';
import { parseUtcDate, utcToday } from '../src/lib/time.ts';
import { modules } from '../src/modules/registry.ts';
import { readJson } from './json-file.ts';
import { fetchBitstamp } from './sources/bitstamp.ts';
import { fetchCoinMetrics } from './sources/coinmetrics.ts';
import { makeHttp } from './sources/http.ts';
import { runModules } from './steps/run-modules.ts';
import { updateHalvings } from './steps/update-halvings.ts';
import { updatePrices } from './steps/update-prices.ts';
import { checkHalvings, checkPrices } from './steps/validate.ts';

const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const dataPath = (rel: string) => DATA + rel;
const PRICES = dataPath('prices/btc-usd.json');
const HALVINGS = dataPath('chain/halvings.json');

function validate(): boolean {
  const results = [
    { path: PRICES, errors: checkPrices(readJson(PRICES)) },
    { path: HALVINGS, errors: checkHalvings(readJson(HALVINGS)) },
  ];
  for (const { path, errors } of results) {
    console.log(errors.length ? `✗ ${path}\n  ${errors.slice(0, 20).join('\n  ')}` : `✓ ${path}`);
  }
  return results.every((r) => r.errors.length === 0);
}

/** Runs every module's build hook live, as of the last priced day. */
function build(): boolean {
  const prices = (readJson(PRICES) as BtcUsdDaily).rows;
  const halvings = (readJson(HALVINGS) as BtcHalvings).past.map((h) => parseUtcDate(h.date));
  const asOf = parseUtcDate(prices.at(-1)![0]);
  for (const run of runModules({ root: DATA, asOf, mode: 'live', data: { prices, halvings }, modules })) {
    console.log(`${run.id}: ${run.written.length ? run.written.join(', ') : 'unchanged'} (as of ${asOf})`);
  }
  return true;
}

async function update(): Promise<boolean> {
  const now = new Date();
  const today = utcToday(now);
  const http = makeHttp();
  // Sequential: a failed price update must leave halvings.json untouched too.
  const prices = await updatePrices({
    path: PRICES,
    today,
    now,
    io: { coinmetrics: (t) => fetchCoinMetrics(http, t), bitstamp: (from, t) => fetchBitstamp(http, from, t) },
  });
  const halvings = await updateHalvings({ path: HALVINGS, today, now, http });
  for (const w of prices.warnings) console.warn(`warning: ${w}`);
  console.log(`prices: ${prices.changed ? 'updated' : 'unchanged'}, ${prices.rows} rows (${prices.bitstampRows} from Bitstamp)`);
  console.log(`halvings: ${halvings.changed ? 'updated' : 'unchanged'}, next ${halvings.file.estimate.next[0]!.height} ≈ ${halvings.file.estimate.next[0]!.date}`);
  return validate() && build();
}

const commands: Record<string, () => boolean | Promise<boolean>> = { validate, update, build };
const command = commands[process.argv[2] ?? ''];
if (!command) {
  console.error(`usage: node pipeline/cli.ts <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
process.exitCode = (await command()) ? 0 : 1;
