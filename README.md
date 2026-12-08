# Unnamed ₿itcoin Site

![The Power-law bands page of Unnamed Bitcoin Site](docs/readme.png)

**Live site:** https://unnamed-bitcoin-site.vercel.app

A personal study of Bitcoin's price history, built as a portfolio project. It fits power-law lines to past cycle tops and bottoms, ranks today's price against every day since July 2010, and tests how well the lines held on data they had not seen. It describes past prices and makes no forecasts. Not financial advice.

The site is in progress: more Bitcoin studies will join it over time.

## What's on it

- **Power-law bands** (`/power-law/`): a log–log chart of every daily close with a top, fair and bottom line, cycle tops and bottoms, halvings, and projected markers. Zoom, pan, candles, and a choice of model (the conservative Personal fit, the Traditional power law, or your own exponents).
- **Where Bitcoin stands:** where today's price sits between the bottom line (0%) and the top line (100%), ranked against every past day, by halving era, and against past cycle bottoms or tops. It follows the live price and the model settings.
- **Validation** (`/power-law/validation/`): walk-forward and leave-one-cycle-out tests of the lines, with the typical miss of each.

## How it's built

- A static [Astro](https://astro.build) site in TypeScript, with [Chart.js](https://www.chartjs.org) for the charts, hosted on Vercel.
- Rebuilt after each daily close by a scheduled GitHub Actions job, which fetches the new close, refits the lines and redeploys only when the data changed.
- Every fit, extreme and projection is reproducible from committed data (`data/`), checked against JSON Schema and covered by tests (Vitest for the model, Playwright with axe for the pages).
- The live price comes straight from Coin Metrics in your browser.
- Built with Claude Code.

## Running it locally

Needs Node 22 or later.

```sh
npm install
npm run dev        # http://localhost:4321
npm run gate       # type check, lint, dependency rules, unit tests, data checks, then the browser tests
```

`npm run data:update` fetches new closes and rebuilds the model data; `npm run build` makes the static site in `dist/`.

## Data and credits

- Prices: [Coin Metrics](https://coinmetrics.io) Community Data (CC BY-NC 4.0). Candles: Bitstamp daily OHLC. Halvings: [mempool.space](https://mempool.space).
- [Bitbo's long-term power law](https://charts.bitbo.io/long-term-power-law/): the publicly available power-law chart, and the source of the Traditional preset.
- [Giovanni Santostasi](https://x.com/Giovann35084111) ([u/Econophysicist1](https://www.reddit.com/user/Econophysicist1)): the original discoverer of the Bitcoin power law.
- [Betirement](https://betirement.com/): its conservative power-law top model gave me the idea of a more conservative power law. The Personal (latest fit) model is my own.
- [btcpowerlaw.nl](https://btcpowerlaw.nl/): a clear, well-formatted power-law floor site.

## Licence

The code is under the [MIT License](LICENSE). The data in `data/` is not: it keeps its sources' terms. Coin Metrics prices are CC BY-NC 4.0 (non-commercial, with attribution), and the Bitstamp candles and mempool.space halvings are under their own terms.

By [Mahmood Abdul-Khaliq](https://mahabdulkhaliq.github.io/#projects).
