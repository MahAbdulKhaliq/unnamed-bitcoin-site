// The full pre-commit gate: the static checks in parallel, then the e2e suite (whose web server builds the site).
// Run with `npm run gate`. Exits non-zero, with the failing check's output, on the first failure.
import { spawn } from 'node:child_process';

type Result = { name: string; ok: boolean; ms: number; out: string };

const run = (name: string, cmd: string): Promise<Result> =>
  new Promise((resolve) => {
    const start = Date.now();
    const child = spawn(cmd, { shell: true });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ name, ok: code === 0, ms: Date.now() - start, out }));
  });

const report = (results: Result[]) => {
  for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name.padEnd(10)} ${(r.ms / 1000).toFixed(1)} s`);
  const failed = results.filter((r) => !r.ok);
  for (const r of failed) console.log(`\n--- ${r.name} ---\n${r.out.trim().split('\n').slice(-40).join('\n')}`);
  return failed.length === 0;
};

const started = Date.now();
const statics = await Promise.all([
  run('tsc', 'npx tsc --noEmit -p .'),
  run('lint', 'npm run -s lint'),
  run('depcruise', 'npm run -s depcruise'),
  run('vitest', 'npm test'),
  run('check', 'npm run -s check'),
  run('data', 'npm run -s validate:data'),
  run('types', 'npm run -s gen:types && git diff --exit-code src/lib/data/types.ts'),
]);
if (!report(statics)) process.exit(1);
const e2e = await run('playwright', 'npx playwright test');
const ok = report([e2e]);
const passed = e2e.out.match(/(\d+) passed/)?.[1];
console.log(`\ngate ${ok ? 'passed' : 'FAILED'} in ${((Date.now() - started) / 1000).toFixed(0)} s${passed ? ` (playwright ${passed} passed)` : ''}`);
process.exit(ok ? 0 : 1);
