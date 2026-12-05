import { expect, test } from 'vitest';
import { stringifyData } from './json-file.ts';

test('committed data puts each row on its own line, so a new day is a one-line diff', () => {
  const text = stringifyData({ schemaVersion: 1, columns: ['date', 'close'], rows: [['2026-12-03', 52984.74], ['2026-12-04', 45168.27]] });
  expect(text).toBe('{\n  "schemaVersion": 1,\n  "columns": ["date","close"],\n  "rows": [\n    ["2026-12-03",52984.74],\n    ["2026-12-04",45168.27]\n  ]\n}');
  expect(JSON.parse(text)).toEqual({ schemaVersion: 1, columns: ['date', 'close'], rows: [['2026-12-03', 52984.74], ['2026-12-04', 45168.27]] });
});
