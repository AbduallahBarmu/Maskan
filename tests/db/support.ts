import { loadEnvConfig } from '@next/env';
import { openDb } from '@/server/db/connect';

loadEnvConfig(process.cwd());

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('TEST_DATABASE_URL is not set (see .env.test).');
if (!new URL(url).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must name a database ending in _test: the tests wipe it.');
}
// The app's own code (services, the member store) reads DATABASE_URL: point it here too.
process.env.DATABASE_URL = url;
// Codes are printed, not sent, and fixed so the tests can type them.
process.env.AUTH_TEST_CODE = '246810';
export const TEST_CODE = '246810';
// No timed jobs unless a test turns them on (tests/db/stay-jobs.test.ts).
process.env.JOBS = 'off';

/** The test database: never the one you develop with. */
export function openTestDb() {
  return openDb(url!, 2);
}
