import { describe, expect, test } from 'vitest';
import { renameRetrying, stringifyData } from './json-file.ts';

test('committed data puts each row on its own line, so a new day is a one-line diff', () => {
  const text = stringifyData({ schemaVersion: 1, columns: ['date', 'close'], rows: [['2026-12-03', 52984.74], ['2026-12-04', 45168.27]] });
  expect(text).toBe('{\n  "schemaVersion": 1,\n  "columns": ["date","close"],\n  "rows": [\n    ["2026-12-03",52984.74],\n    ["2026-12-04",45168.27]\n  ]\n}');
  expect(JSON.parse(text)).toEqual({ schemaVersion: 1, columns: ['date', 'close'], rows: [['2026-12-03', 52984.74], ['2026-12-04', 45168.27]] });
});

describe('renameRetrying', () => {
  const failing = (codes: string[]) => {
    const calls: string[] = [];
    const rename = () => {
      const code = codes[calls.length];
      calls.push(code ?? 'ok');
      if (code) throw Object.assign(new Error(code), { code });
    };
    return { rename, calls };
  };
  const slept: number[] = [];
  const sleep = (ms: number) => void slept.push(ms);

  test('retries a rename Windows briefly blocks, then succeeds', () => {
    const { rename, calls } = failing(['EPERM', 'EBUSY', 'EACCES']);
    renameRetrying('a', 'b', rename, sleep);
    expect(calls).toEqual(['EPERM', 'EBUSY', 'EACCES', 'ok']);
  });

  test('rethrows other errors at once, and a lock that never clears after 20 attempts', () => {
    expect(() => renameRetrying('a', 'b', failing(['ENOENT']).rename, sleep)).toThrow('ENOENT');
    const stuck = failing(Array(25).fill('EPERM'));
    expect(() => renameRetrying('a', 'b', stuck.rename, sleep)).toThrow('EPERM');
    expect(stuck.calls).toHaveLength(20);
  });
});
