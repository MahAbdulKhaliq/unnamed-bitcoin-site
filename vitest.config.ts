import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'pipeline/**/*.test.ts', 'tests/unit/**/*.test.ts'] },
});
