import 'server-only';
import { PgBoss } from 'pg-boss';
import { QUEUES } from './queues';

/**
 * One pg-boss per server process, kept across hot reloads while developing. It uses the
 * app's database (DATABASE_URL) and keeps its tables in its own `pgboss` schema, which it
 * creates and upgrades itself; drizzle's migrations never touch it.
 */
const globalForBoss = globalThis as unknown as { maskanBoss?: Promise<PgBoss> };

/** Failed jobs are tried again: 5 times, waiting longer each time (from 30 s). */
const RETRY = { retryLimit: 5, retryDelay: 30, retryBackoff: true } as const;

export function getBoss(): Promise<PgBoss> {
  globalForBoss.maskanBoss ??= start().catch((error: unknown) => {
    globalForBoss.maskanBoss = undefined;
    throw error;
  });
  return globalForBoss.maskanBoss;
}

async function start(): Promise<PgBoss> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set: timed jobs need the database.');
  const boss = new PgBoss({ connectionString: url, schema: 'pgboss', max: 4 });
  boss.on('error', (error) => console.error('[jobs]', error));
  await boss.start();
  for (const name of Object.values(QUEUES)) {
    if (!(await boss.getQueue(name))) await boss.createQueue(name, RETRY);
  }
  return boss;
}

/** Stops it (tests; a server that shuts down). */
export async function stopBoss(): Promise<void> {
  const boss = globalForBoss.maskanBoss;
  globalForBoss.maskanBoss = undefined;
  if (boss) await (await boss).stop({ graceful: false });
}
