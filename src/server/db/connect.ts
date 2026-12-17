import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import * as schema from './schema';

/**
 * Opens a database by its link. Used by the app (client.ts), the scripts in scripts/ and
 * the database tests; it has no `server-only` guard so those can load it outside Next.js.
 */
export function openDb(url: string, max = 10) {
  const pool = new Pool({ connectionString: url, max });
  return { db: drizzle(pool, { schema }), pool };
}

export type Db = ReturnType<typeof openDb>['db'];

/** A database on this machine (Docker on your laptop or in CI), never a server's. */
export function isLocalDatabase(url: string | undefined): boolean {
  if (!url) return false;
  const host = new URL(url).hostname;
  return host === '127.0.0.1' || host === 'localhost';
}

/** Wipes every table and runs all migrations: a clean database. Never on production. */
export async function resetDb(db: Db) {
  await db.execute('DROP SCHEMA IF EXISTS drizzle CASCADE');
  await db.execute('DROP SCHEMA IF EXISTS public CASCADE');
  await db.execute('CREATE SCHEMA public');
  await migrate(db, { migrationsFolder: 'drizzle' });
}
