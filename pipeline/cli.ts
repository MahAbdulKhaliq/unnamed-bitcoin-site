import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { BtcHalvings, BtcUsdDaily, PowerLawVintages } from '../src/lib/data/types.ts';
import { addDays, parseUtcDate, utcToday, type UtcDate } from '../src/lib/time.ts';
import { modules } from '../src/modules/registry.ts';
import { httpWithForcedFailures, parseForceFail, withForcedFailures } from './force-fail.ts';
import { readJson, writeData } from './json-file.ts';
import { fetchBitstamp } from './sources/bitstamp.ts';
import { fetchChartInspect, privatePath } from './sources/chartinspect.ts';
import { fetchCoinMetrics } from './sources/coinmetrics.ts';
import { makeHttp } from './sources/http.ts';
import { reconstruct } from './steps/reconstruct.ts';
import { runModules, type LoadedData } from './steps/run-modules.ts';
import { updateHalvingsOrKeep } from './steps/update-halvings.ts';
import { updateOhlcOrKeep } from './steps/update-ohlc.ts';
import { updatePrices } from './steps/update-prices.ts';
import { checkBootstrap, checkHalvings, checkOhlc, checkPrices, checkValidation, checkVintages } from './steps/validate.ts';

const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const dataPath = (rel: string) => DATA + rel;
const PRICES = dataPath('prices/btc-usd.json');
const OHLC = dataPath('prices/btc-ohlc.json');
const HALVINGS = dataPath('chain/halvings.json');
const VALIDATION = dataPath('modules/power-law/validation.json');
const BOOTSTRAP = dataPath('modules/power-law/bootstrap.json');

/** Every year file of the power-law vintages, checked in year order so asOf order holds across files. */
function vintageResults() {
  const dir = dataPath('modules/power-law/vintages/');
  let after: string | undefined;
  return readdirSync(dir)
    .filter((f) => /^\d{4}\.json$/.test(f))
    .sort()
    .map((f) => {
      const value = readJson(dir + f) as PowerLawVintages;
      const errors = checkVintages(value, after);
      after = value.vintages?.at(-1)?.asOf ?? after;
      return { path: dir + f, errors };
    });
}

function validate(): boolean {
  const results = [
    { path: PRICES, errors: checkPrices(readJson(PRICES)) },
    { path: OHLC, errors: checkOhlc(readJson(OHLC)) },
    { path: HALVINGS, errors: checkHalvings(readJson(HALVINGS)) },
    ...vintageResults(),
    { path: VALIDATION, errors: checkValidation(readJson(VALIDATION)) },
    { path: BOOTSTRAP, errors: checkBootstrap(readJson(BOOTSTRAP)) },
  ];
  for (const { path, errors } of results) {
    console.log(errors.length ? `✗ ${path}\n  ${errors.slice(0, 20).join('\n  ')}` : `✓ ${path}`);
  }
  return results.every((r) => r.errors.length === 0);
}

function loadData(): { data: LoadedData; lastDay: UtcDate } {
  const prices = (readJson(PRICES) as BtcUsdDaily).rows;
  const halvings = (readJson(HALVINGS) as BtcHalvings).past.map((h) => parseUtcDate(h.date));
  return { data: { prices, halvings }, lastDay: parseUtcDate(prices.at(-1)![0]) };
}

/** Runs every module's build hook live, as of the last priced day. */
function build(): boolean {
  const { data, lastDay: asOf } = loadData();
  for (const run of runModules({ root: DATA, asOf, mode: 'live', data, modules })) {
    console.log(`${run.id}: ${run.written.length ? run.written.join(', ') : 'unchanged'} (as of ${asOf})`);
  }
  return true;
}

/**
 * Rebuilds module history day by day from 2015-01-01 into data/, or into the directory given after the
 * command (a scratch root, to regenerate history without touching the committed files).
 */
function reconstructAll(): boolean {
  const { data, lastDay } = loadData();
  const from = parseUtcDate('2015-01-01');
  const root = process.argv[3] ?? DATA;
  console.log(`reconstruct: ${reconstruct({ root, from, to: lastDay, data, modules })} days wrote files (${from} to ${lastDay}) under ${root}`);
  return true;
}

async function update(): Promise<boolean> {
  const now = new Date();
  const today = utcToday(now);
  const http = makeHttp();
  const failing = parseForceFail(process.env.FORCE_FAIL);
  if (failing.size) console.warn(`FORCE_FAIL: ${[...failing].join(', ')} will fail on purpose`);
  // Sequential: a failed price update must leave the other files untouched too. An OHLC or halvings failure only warns.
  const io = withForcedFailures({ coinmetrics: (t) => fetchCoinMetrics(http, t), bitstamp: (from, t) => fetchBitstamp(http, from, t) }, failing);
  const prices = await updatePrices({ path: PRICES, today, now, io });
  const ohlc = await updateOhlcOrKeep({ path: OHLC, today, now, bitstamp: io.bitstamp });
  const halvings = await updateHalvingsOrKeep({ path: HALVINGS, today, now, http: httpWithForcedFailures(http, failing) });
  for (const w of [...prices.warnings, ...[ohlc.warning, halvings.warning].filter((w) => w !== undefined)]) console.warn(`warning: ${w}`);
  console.log(`prices: ${prices.changed ? 'updated' : 'unchanged'}, ${prices.rows} rows (${prices.bitstampRows} from Bitstamp)`);
  console.log(`ohlc: ${ohlc.changed ? 'updated' : 'unchanged'}, ${ohlc.rows} rows`);
  console.log(`halvings: ${halvings.changed ? 'updated' : 'unchanged'}, next ${halvings.file.estimate.next[0]!.height} ≈ ${halvings.file.estimate.next[0]!.date}`);
  return validate() && build();
}

/** Local only: one ChartInspect metric into the gitignored data/private/. Usage: chartinspect <metric> [from] [to]. */
async function chartInspect(): Promise<boolean> {
  const [metric = '', from = '2010-07-18', to = addDays(utcToday(new Date()), -1)] = process.argv.slice(3);
  try {
    const file = await fetchChartInspect({ key: process.env.CHARTINSPECT_API_KEY, metric, from: parseUtcDate(from), to: parseUtcDate(to) });
    const path = privatePath(DATA, metric);
    writeData(path, file);
    console.log(`chartinspect: ${file.rows.length} rows of ${metric} written to ${path}`);
    return true;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return false;
  }
}

const commands: Record<string, () => boolean | Promise<boolean>> = { validate, update, build, reconstruct: reconstructAll, chartinspect: chartInspect };
const command = commands[process.argv[2] ?? ''];
if (!command) {
  console.error(`usage: node pipeline/cli.ts <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
process.exitCode = (await command()) ? 0 : 1;
