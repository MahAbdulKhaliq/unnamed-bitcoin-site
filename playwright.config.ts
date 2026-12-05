import { defineConfig, devices } from '@playwright/test';

// Locally we drive the system Edge so no browser download is needed; CI installs Chromium.
const channel = process.env.CI ? undefined : 'msedge';

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:4321' },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) } }],
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4321', reuseExistingServer: !process.env.CI },
});
