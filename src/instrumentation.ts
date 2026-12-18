/**
 * Runs once when a server starts. Starts the timed jobs worker (request clock, arrival
 * reminder) in the Node.js server, unless JOBS_WORKER=off (the end-to-end tests) or
 * JOBS=off. It never holds the server back: if it cannot start, that is logged.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  if (process.env.JOBS === 'off' || process.env.JOBS_WORKER === 'off') return;
  if (!process.env.DATABASE_URL) return;
  const { startJobWorker } = await import('./server/jobs/worker');
  startJobWorker().catch((error: unknown) => console.error('[jobs] worker did not start', error));
}
