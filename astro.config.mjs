import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  // The Percentile page became the "Where Bitcoin stands" section of the power-law page (2026-12-07).
  redirects: { '/percentile/': '/power-law/#standing' },
});
