import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests for what jsdom cannot check: layout, focus and the top
 * layer. They run against dist/, so build first (`npm run build`).
 */
const PORT = 8766;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`
  },
  webServer: {
    command: `npx http-server -p ${PORT} -c-1 --silent`,
    url: `http://localhost:${PORT}/e2e/fixture.html`,
    reuseExistingServer: !process.env.CI
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } }
  ]
});
