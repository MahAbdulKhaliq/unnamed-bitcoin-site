import type { Http } from './http.ts';

export interface Block {
  height: number;
  hash: string;
  /** Block header time, Unix seconds. */
  timestamp: number;
}

export const MEMPOOL_API = 'https://mempool.space/api';

export async function blockAtHeight(http: Http, height: number): Promise<Block> {
  const hash = (await http.text(`${MEMPOOL_API}/block-height/${height}`)).trim();
  const b = (await http.json(`${MEMPOOL_API}/block/${hash}`)) as { id: string; height: number; timestamp: number };
  if (b.height !== height || b.id !== hash) throw new Error(`mempool: block ${hash} is not at height ${height}`);
  return { height, hash, timestamp: b.timestamp };
}

/** The block mempool.space reports as the latest one at or before `unixSeconds`. */
export async function blockAtTime(http: Http, unixSeconds: number): Promise<Block> {
  const b = (await http.json(`${MEMPOOL_API}/v1/mining/blocks/timestamp/${unixSeconds}`)) as { height: number; hash: string; timestamp: string };
  const timestamp = Date.parse(b.timestamp) / 1000;
  if (!Number.isInteger(timestamp) || timestamp > unixSeconds) throw new Error(`mempool: unexpected block time ${b.timestamp} for ${unixSeconds}`);
  return { height: b.height, hash: b.hash, timestamp };
}
