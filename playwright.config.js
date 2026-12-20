import { defineConfig } from '@playwright/test';

const origin = 'http://127.0.0.1:4173';
// Workers inherit the run ID. Keep before/after evidence in separate folders.
process.env.FPV_QA_TIME ??= new Date().toISOString().replaceAll(':', '-');
const run = 'qa-artifacts/run-' + process.env.FPV_QA_TIME.replace(/[^0-9TZ.-]/g, '_');
const executablePath = process.env.FPV_CHROMIUM_PATH;

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 150_000,
  expect: { timeout: 20_000 },
  outputDir: run + '/cases',
  reporter: [
    ['list'],
    ['json', { outputFile: run + '/results.json' }],
    ['html', { outputFolder: 'qa-artifacts/report', open: 'never' }],
  ],
  use: {
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'quadro.intro.enabled.v1', value: '0' }] }] }, // QUADRO-AUDIO
    browserName: 'chromium',
    launchOptions: executablePath ? { executablePath } : {},
    headless: true,
    baseURL: origin,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    screenshot: 'only-on-failure',
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
  webServer: {
    command: 'node tools/betaflight/qa-host.mjs',
    gracefulShutdown: { signal:'SIGTERM', timeout:18000 },
    url: origin,
    timeout: 30_000,
    reuseExistingServer: false,
  },
});
