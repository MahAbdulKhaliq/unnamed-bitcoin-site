import { defineConfig, devices } from '@playwright/test';

// Locally we drive the system Edge so no browser download is needed; CI installs Chromium.
const channel = process.env.CI ? undefined : 'msedge';
// By default the suite builds the site and serves it on its own port, so it never tests the operator's dev server
// on 4321. BASE_URL points it at an instance that is already running, such as the verify skill's preview on 4329.
const PORT = 4322;
const baseURL = process.env.BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'tests/e2e',
  // Reduced motion by default, so specs see final states with no timing; motion.spec turns it back on.
  use: { baseURL, screenshot: 'only-on-failure', trace: 'retain-on-failure', reducedMotion: 'reduce' },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) } }],
  ...(process.env.BASE_URL ? {} : { webServer: { command: `npm run build && npm run preview -- --port ${PORT}`, url: baseURL, reuseExistingServer: false } }),
});
