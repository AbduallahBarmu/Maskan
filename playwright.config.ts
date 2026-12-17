import { defineConfig, devices } from '@playwright/test';
import { E2E_PORT as PORT, e2eEnv } from './tests/e2e/support/env';
import { signedInAs } from './tests/e2e/support/session';

const isCI = Boolean(process.env.CI);

/**
 * End-to-end tests. Locally they start `next dev`; in CI they run against the
 * production build (`npm run build` happens first in the workflow). Either way the app
 * runs against the test database, which the global setup wipes and fills: start it first
 * with `npm run db:up`.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Tests start signed in as Layla, the Guest test account. Others pick an account with
    // `test.use({ storageState: signedInAs('host') })` from tests/e2e/support/session.ts.
    storageState: signedInAs('guest'),
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: isCI ? `npm run start -- --port ${PORT}` : `npm run dev -- --port ${PORT}`,
    // A page that reads no data: the global setup may still be filling the database.
    url: `http://localhost:${PORT}/help`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    env: e2eEnv,
  },
});
