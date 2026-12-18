/**
 * What the app under test runs with: the test database (wiped by each run), and test-only
 * values that no real server uses. Shared by playwright.config.ts and the global setup.
 */
export const E2E_PORT = 3100;

export const e2eEnv = {
  DATABASE_URL:
    process.env.E2E_DATABASE_URL ?? 'postgres://maskan:maskan@127.0.0.1:5433/maskan_test',
  BETTER_AUTH_SECRET: 'e2e-only-secret-not-used-by-any-server-0000',
  BETTER_AUTH_URL: `http://localhost:${E2E_PORT}`,
  // Every one-time code is this in the tests (src/server/auth/deliver.ts).
  AUTH_TEST_CODE: '246810',
  // Uploaded photos go to a folder here, never to cloud storage.
  STORAGE_DRIVER: 'local',
  // Jobs are scheduled as in the app, but no worker runs them: the sample stays stay put.
  JOBS_WORKER: 'off',
  LOCAL_STORAGE_DIR: '.storage/e2e',
};

export const TEST_CODE = e2eEnv.AUTH_TEST_CODE;

/** Where the global setup leaves each sample member's session cookie. */
export const AUTH_DIR = 'tests/e2e/.auth';

/**
 * The Admin test account's authenticator key in the test database (global-setup.ts), so a
 * test can make the code her app would show. Test-only: no server uses it.
 */
export const E2E_ADMIN_TOTP_KEY = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
