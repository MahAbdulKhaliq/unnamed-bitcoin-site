import { fileURLToPath } from 'node:url';
import { utcToday } from '../src/lib/time.ts';
import { readJson } from './json-file.ts';
import { fetchBitstamp } from './sources/bitstamp.ts';
import { fetchCoinMetrics } from './sources/coinmetrics.ts';
import { makeHttp } from './sources/http.ts';
import { updateHalvings } from './steps/update-halvings.ts';
import { updatePrices } from './steps/update-prices.ts';
import { checkHalvings, checkPrices } from './steps/validate.ts';

const dataPath = (rel: string) => fileURLToPath(new URL(`../data/${rel}`, import.meta.url));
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
  return validate();
}

const commands: Record<string, () => boolean | Promise<boolean>> = { validate, update };
const command = commands[process.argv[2] ?? ''];
if (!command) {
  console.error(`usage: node pipeline/cli.ts <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
process.exitCode = (await command()) ? 0 : 1;
