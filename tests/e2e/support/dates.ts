import { test } from '@playwright/test';

const DAY = 86_400_000;
/** Each call gets its own window; a stay of up to 62 nights fits with room to spare. */
const WINDOW_DAYS = 64;
/** Calls one worker can make before its windows would reach the next worker's. */
const WINDOWS_PER_WORKER = 30;
/** Workers one run can start, restarts included. */
const WORKERS_PER_RUN = 16;
const START = Date.UTC(2030, 0, 1);

let calls = 0;

/**
 * Dates no other test uses, for tests that make their own request on a shared room.
 *
 * Random dates used to collide now and then: accepting one request declines every
 * other request on overlapping dates, so a test running at the same moment lost its
 * request. Here each worker has its own block of windows and takes them in turn, and
 * each run (see global-setup.ts) has its own range of blocks, for a reused local server.
 */
export function uniqueDates(nights: number): { in: string; out: string } {
  if (nights > WINDOW_DAYS - 2) throw new Error(`uniqueDates: at most ${WINDOW_DAYS - 2} nights`);
  const run = Number(process.env.E2E_RUN_SEED ?? 0);
  const worker = test.info().workerIndex % WORKERS_PER_RUN;
  const call = calls++ % WINDOWS_PER_WORKER;
  const slot = (run * WORKERS_PER_RUN + worker) * WINDOWS_PER_WORKER + call;
  const start = new Date(START + slot * WINDOW_DAYS * DAY);
  const end = new Date(start.getTime() + nights * DAY);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { in: iso(start), out: iso(end) };
}

/**
 * A day counted from today, as the sample data counts it (src/server/db/sample): its
 * upcoming stays are dated from the day the database was reset, which is today in a run.
 */
export function sampleDay(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
}

/** "4 Apr" (or "4 April" with a long month), as the pages write a day. */
export function dayMonth(iso: string, month: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month,
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}
