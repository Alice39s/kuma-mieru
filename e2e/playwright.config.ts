import { defineConfig } from '@playwright/test';

const webBaseUrl = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const iosBaseUrl = process.env.E2E_BASE_URL ?? 'http://bs-local.com:3000';
const docsBaseUrl = process.env.DOCS_BASE_URL ?? 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './specs',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 180_000,
  expect: {
    timeout: 15_000,
  },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    navigationTimeout: 30_000,
    actionTimeout: 15_000,
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['**/docs.spec.ts'],
      use: {
        browserName: 'chromium',
        baseURL: webBaseUrl,
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'bs-android',
      testMatch: ['**/web.spec.ts'],
      use: {
        baseURL: webBaseUrl,
        trace: 'off',
        screenshot: 'off',
      },
    },
    {
      name: 'bs-ios',
      testMatch: ['**/web.spec.ts'],
      use: {
        baseURL: iosBaseUrl,
        trace: 'off',
        screenshot: 'off',
      },
    },
    {
      name: 'docs',
      testMatch: ['**/docs.spec.ts'],
      use: {
        browserName: 'chromium',
        baseURL: docsBaseUrl,
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
});
