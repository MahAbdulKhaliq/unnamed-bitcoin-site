import { readFileSync } from 'node:fs';
import Ajv, { type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

export type DatasetId = 'prices' | 'halvings';
export type Validation = { ok: true } | { ok: false; errors: string[] };

const ajv = new Ajv({ allErrors: true, strict: true, strictTuples: false });
addFormats(ajv);

const compile = (id: DatasetId): ValidateFunction =>
  ajv.compile(JSON.parse(readFileSync(new URL(`../data/schema/${id}.schema.json`, import.meta.url), 'utf8')));

const validators: Record<DatasetId, ValidateFunction> = { prices: compile('prices'), halvings: compile('halvings') };

export function validateDataset(id: DatasetId, value: unknown): Validation {
  const v = validators[id];
  if (v(value)) return { ok: true };
  return { ok: false, errors: (v.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message}`) };
}
