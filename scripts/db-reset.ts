/**
 * `npm run db:reset`: wipes the local database, runs every migration and loads the
 * sample data. Refuses anything but a database on this machine.
 */
import { loadEnvConfig } from '@next/env';
import { openDb, resetDb } from '../src/server/db/connect';
import { seed } from '../src/server/db/seed';

loadEnvConfig(process.cwd());

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.local.');
  const host = new URL(url).hostname;
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw new Error(`Refusing to reset a database that is not on this machine (${host}).`);
  }
  const { db, pool } = openDb(url, 1);
  try {
    await resetDb(db);
    if (!process.argv.includes('--empty')) await seed(db);
    console.log(
      process.argv.includes('--empty') ? 'Database reset, empty.' : 'Database reset and seeded.',
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
