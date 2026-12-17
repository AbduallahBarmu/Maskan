import { loadEnvConfig } from '@next/env';
import { openDb } from '@/server/db/connect';

loadEnvConfig(process.cwd());

/** The test database: never the one you develop with. */
export function openTestDb() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set. Copy .env.example to .env.local.');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must name a database ending in _test: the tests wipe it.');
  }
  return openDb(url, 2);
}
