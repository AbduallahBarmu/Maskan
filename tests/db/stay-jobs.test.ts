import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stayThreadId } from '@/lib/message-rules';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { getBoss, stopBoss } from '@/server/jobs/boss';
import { QUEUES } from '@/server/jobs/queues';
import { pgBossStayJobs, setStayJobs } from '@/server/jobs/scheduler';
import { expireRequest, remindArrival, stableId } from '@/server/services/stay-jobs';
import { messageStore } from '@/server/store/messages';
import { stayStore } from '@/server/store/stays';
import type { Stay } from '@/types/stay';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
  // This file runs the real pg-boss on the test database.
  setStayJobs(pgBossStayJobs);
});
afterAll(async () => {
  setStayJobs(undefined);
  await stopBoss();
  await pool.end();
});

const SENT = new Date('2028-03-01T09:00:00Z');

function request(listingId: string, overrides: Partial<Stay> = {}): Stay {
  const id = `job-${crypto.randomUUID()}`;
  return {
    id,
    reference: `MSK-J${id.slice(-3)}`,
    listingId,
    guestId: 'member-layla',
    checkIn: '2028-03-10',
    checkOut: '2028-03-12',
    guests: 1,
    message: '',
    status: 'requested',
    instant: false,
    sentAt: SENT.toISOString(),
    expiresAt: new Date(SENT.getTime() + 24 * 3600_000).toISOString(),
    shareWithContacts: false,
    ...overrides,
  };
}

/** The job waiting for a stay in a queue, if any. */
async function waiting(queue: string, stayId: string) {
  const boss = await getBoss();
  return boss.findJobs<{ stayId: string }>(queue, { key: stayId, queued: true });
}

describe('timed jobs in pg-boss', () => {
  it('sets the clock with the request, moves it once, and drops it on acceptance', async () => {
    const stay = request('room-near-university');
    await stayStore().insert(stay);
    let jobs = await waiting(QUEUES.requestClock, stay.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].data).toEqual({ stayId: stay.id });
    expect(jobs[0].startAfter.toISOString()).toBe(stay.expiresAt);

    // She answered the host's question: the clock restarts; still one job, at the new time.
    const restarted = new Date(SENT.getTime() + 30 * 3600_000).toISOString();
    await stayStore().update(stay.id, { expiresAt: restarted, clockRestarted: true });
    jobs = await waiting(QUEUES.requestClock, stay.id);
    expect(jobs.map((j) => j.startAfter.toISOString())).toEqual([restarted]);

    // Accepted: no clock; a reminder at 10:00 Istanbul time (07:00 UTC) the day before.
    await stayStore().update(stay.id, {
      status: 'confirmed',
      confirmedAt: SENT.toISOString(),
      expiresAt: undefined,
    });
    expect(await waiting(QUEUES.requestClock, stay.id)).toHaveLength(0);
    const reminder = await waiting(QUEUES.arrivalReminder, stay.id);
    expect(reminder.map((j) => j.startAfter.toISOString())).toEqual(['2028-03-09T07:00:00.000Z']);

    // Cancelled: the reminder goes too.
    await stayStore().update(stay.id, { status: 'cancelledByGuest' });
    expect(await waiting(QUEUES.arrivalReminder, stay.id)).toHaveLength(0);
  });

  it('drops the clock when the host declines or she withdraws', async () => {
    for (const status of ['declined', 'withdrawn'] as const) {
      const stay = request('family-spare-room');
      await stayStore().insert(stay);
      expect(await waiting(QUEUES.requestClock, stay.id)).toHaveLength(1);
      await stayStore().update(stay.id, { status, expiresAt: undefined });
      expect(await waiting(QUEUES.requestClock, stay.id)).toHaveLength(0);
    }
  });

  it('writes the expiry, its notice and its log entry once, however often it runs', async () => {
    const stay = request('guesthouse-sultanahmet');
    await stayStore().insert(stay);
    const due = new Date(SENT.getTime() + 24 * 3600_000);
    expect(await expireRequest(stay.id, due)).toBe('done');
    expect(await expireRequest(stay.id, due)).toBe('done');
    expect((await stayStore().get(stay.id))?.status).toBe('expired');
    const thread = await messageStore().get(stayThreadId(stay.id));
    expect(thread?.messages.filter((m) => m.id === stableId(stay.id, 'expired'))).toHaveLength(1);
    const { rows } = await db.execute<{ n: number; sender: string | null }>(
      sql`select count(*)::int as n, max(sender_id) as sender from messages
          where id = ${stableId(stay.id, 'expired')}`,
    );
    expect(rows[0]).toEqual({ n: 1, sender: null });
    const audit = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from audit_log
          where about = ${stay.reference} and action = 'expiredRequest' and staff_id = 'system'`,
    );
    expect(audit.rows[0].n).toBe(1);
    // Expired: nothing waits for it any more.
    expect(await waiting(QUEUES.requestClock, stay.id)).toHaveLength(0);
  });

  it('marks the reminder sent, so neither the job nor the sweep sends it again', async () => {
    const stay = request('bright-room-by-the-sea', {
      status: 'confirmed',
      confirmedAt: SENT.toISOString(),
    });
    await stayStore().insert(stay);
    const tenAm = new Date('2028-03-09T07:00:00Z');
    expect(await remindArrival(stay.id, tenAm)).toBe('done');
    expect(await remindArrival(stay.id, new Date(tenAm.getTime() + 60_000))).toBe('done');
    expect((await stayStore().get(stay.id))?.remindedAt).toBe(tenAm.toISOString());
    expect(await waiting(QUEUES.arrivalReminder, stay.id)).toHaveLength(0);
    expect(await stayStore().dueForJobs(tenAm)).not.toContainEqual(
      expect.objectContaining({ id: stay.id }),
    );
    const thread = await messageStore().get(stayThreadId(stay.id));
    expect(thread?.messages.filter((m) => m.senderId === 'maskan')).toHaveLength(1);
  });
});
