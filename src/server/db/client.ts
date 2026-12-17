import 'server-only';
import type { Pool } from 'pg';
import { openDb, type Db } from './connect';

/**
 * The app's database. `DATABASE_URL` comes from `.env.local` on your machine (see
 * `.env.example`) and from the server's environment in production; never from git.
 * One pool per server process, kept across hot reloads while developing.
 */
const globalForDb = globalThis as unknown as { maskan?: { db: Db; pool: Pool } };

export function getDb(): Db {
  // Pages are prerendered during the build. Member data must not be baked into them: a
  // page that reads the database belongs behind Suspense, at request time.
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    throw new Error('The database was read while prerendering. Read it at request time.');
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.local.');
  globalForDb.maskan ??= openDb(url);
  return globalForDb.maskan.db;
}
