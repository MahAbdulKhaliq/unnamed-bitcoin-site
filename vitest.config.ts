import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The power-law hook tests run the 20k-draw bootstrap several times; 5 s is too tight on a slow machine.
  test: { testTimeout: 30_000, include: ['src/**/*.test.ts', 'pipeline/**/*.test.ts', 'tests/unit/**/*.test.ts', 'tests/oracle/**/*.test.ts'] },
});
