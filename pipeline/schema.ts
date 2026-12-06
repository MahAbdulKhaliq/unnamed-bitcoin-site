import { readFileSync } from 'node:fs';
import Ajv, { type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

/** Every file kind with a schema in data/schema/: the shared datasets and the power-law module's outputs. */
export const SCHEMA_IDS = ['prices', 'ohlc', 'halvings', 'vintages', 'validation', 'bootstrap'] as const;
export type SchemaId = (typeof SCHEMA_IDS)[number];
export type Validation = { ok: true } | { ok: false; errors: string[] };

const ajv = new Ajv({ allErrors: true, strict: true, strictTuples: false, allowUnionTypes: true });
addFormats(ajv);

const validators = Object.fromEntries(
  SCHEMA_IDS.map((id) => [id, ajv.compile(JSON.parse(readFileSync(new URL(`../data/schema/${id}.schema.json`, import.meta.url), 'utf8')))]),
) as Record<SchemaId, ValidateFunction>;

export function validateDataset(id: SchemaId, value: unknown): Validation {
  const v = validators[id];
  if (v(value)) return { ok: true };
  return { ok: false, errors: (v.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message}`) };
}
