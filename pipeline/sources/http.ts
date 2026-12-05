export class HttpError extends Error {
  readonly url: string;
  readonly status: number;
  constructor(url: string, status: number) {
    super(`HTTP ${status} from ${url}`);
    this.url = url;
    this.status = status;
  }
}

export interface Http {
  json(url: string): Promise<unknown>;
  text(url: string): Promise<string>;
}

interface HttpOptions {
  fetch?: typeof fetch;
  retries?: number;
  backoffMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const retryable = (status: number) => status === 429 || status >= 500;

/** GET with retries on network errors, 429 and 5xx. Other 4xx fail at once. */
export function makeHttp({ fetch: doFetch = fetch, retries = 3, backoffMs = 2000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }: HttpOptions = {}): Http {
  async function get(url: string): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await doFetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'bitcoin-site-data/1' } });
        if (res.ok) return res;
        if (!retryable(res.status) || attempt >= retries) throw new HttpError(url, res.status);
      } catch (err) {
        if (err instanceof HttpError || attempt >= retries) throw err;
      }
      await sleep(backoffMs * 2 ** attempt);
    }
  }
  return {
    json: async (url) => (await get(url)).json(),
    text: async (url) => (await get(url)).text(),
  };
}
