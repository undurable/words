import { defineConfig, devices } from '@playwright/test';

/**
 * E2E suite, spec §12. Runs against the production build (service worker
 * included) on a mobile viewport. Uses the locally installed Chrome.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    ...devices['Pixel 7'],
    channel: 'chrome',
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
