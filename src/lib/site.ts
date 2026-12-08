/** The site's name (owner, 2026-12-07): a deliberate joke for a small portfolio project, and the only one. */
export const SITE_NAME = 'Unnamed Bitcoin Site';

/** The production address, for link-preview tags, which need absolute URLs. */
export const SITE_URL = 'https://unnamed-bitcoin-site.vercel.app';

/** The one-line summary a shared link shows (the portfolio's description, first paragraph). */
export const SITE_DESCRIPTION =
  "A personal study of Bitcoin's price history. It fits power-law lines to past cycle tops and bottoms, ranks today's live price against every day since 2010, and tests how well the lines held on data they had not seen. It describes past prices and makes no forecasts.";

/** Where the About page leads back to. */
export const PORTFOLIO_URL = 'https://mahabdulkhaliq.github.io/';
/** The public source repository (public since 2026-12-08). */
export const REPO_URL = 'https://github.com/MahAbdulKhaliq/unnamed-bitcoin-site';

/**
 * The name as it is drawn in the top bar and the home heading, word by word: the Bitcoin sign (U+20BF) for the B, and
 * each word's first letter in Bitcoin orange (owner, 2026-12-08). Screen readers get SITE_NAME instead.
 */
export const SITE_MARK_WORDS = ['Unnamed', '₿itcoin', 'Site'] as const;
