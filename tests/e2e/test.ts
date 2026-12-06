// The e2e `test`: every page in the test's context sees Coin Metrics' live API and Bitstamp's candles answer "nothing
// newer", so the committed data is all the chart shows and no spec depends on the network. A spec that routes the API itself wins (later routes go first).
import { test as base } from '@playwright/test';

export { expect, type Page } from '@playwright/test';

export const LIVE_API = 'https://community-api.coinmetrics.io/**';
export const BITSTAMP_API = 'https://www.bitstamp.net/**';
export const corsJson = (body: unknown, status = 200) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

export const test = base.extend<{ quietLiveApi: void }>({
  quietLiveApi: [
    async ({ context }, use) => {
      await context.route(LIVE_API, (route) => route.fulfill(corsJson({ data: [] })));
      await context.route(BITSTAMP_API, (route) => route.fulfill(corsJson({ data: { pair: 'BTC/USD', ohlc: [] } })));
      await use();
    },
    { auto: true },
  ],
});
