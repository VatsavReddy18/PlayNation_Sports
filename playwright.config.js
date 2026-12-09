import { defineConfig } from '@playwright/test';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const testDatabase = process.env.PLAYNATION_E2E_DB_FILE || join(tmpdir(), 'playnation-phase08-e2e', 'playnation.sqlite');

export default defineConfig({
  testDir: './tests/browser',
  testMatch: '**/*.e2e.js',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3137',
    browserName: 'chromium',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'node --env-file-if-exists=.env server.mjs',
    url: 'http://127.0.0.1:3137/api/v1/ready',
    reuseExistingServer: false,
    timeout: 30_000,
    env: { PORT: '3137', PLAYNATION_DB_FILE: testDatabase }
  }
});
