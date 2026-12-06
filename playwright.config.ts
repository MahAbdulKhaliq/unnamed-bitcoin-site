import { defineConfig, devices } from '@playwright/test';

// Locally we drive the system Edge so no browser download is needed; CI installs Chromium.
const channel = process.env.CI ? undefined : 'msedge';
// BASE_URL points the suite at another instance, such as the verify skill's own preview on port 4329.
const baseURL = process.env.BASE_URL ?? 'http://localhost:4321';

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) } }],
  webServer: { command: 'npm run build && npm run preview', url: baseURL, reuseExistingServer: !process.env.CI },
});
