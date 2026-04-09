import { defineConfig } from '@playwright/test';

const baseURL = process.env.BASE_URL || process.env.QA_FRONTEND_URL || 'http://127.0.0.1:3000';

export default defineConfig({
  testDir: './tests',
  testMatch: ['**/release-*.spec.js'],
  timeout: 120_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report/release', open: 'never' }],
  ],
});
