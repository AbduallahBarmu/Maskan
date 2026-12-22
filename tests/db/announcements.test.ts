import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import * as t from '@/server/db/schema';
import { seed } from '@/server/db/seed';
import { announce, withdrawAnnouncement } from '@/server/services/admin/announcements';
import { announcementStore } from '@/server/store/announcements';
import type { StaffMember } from '@/types/admin';
import type { Announcement } from '@/types/announcement';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const at = '2026-12-22T10:00:00.000Z';
const later = '2026-12-23T10:00:00.000Z';

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

it('keeps announcements, the first withdrawal and the first time each member read one', async () => {
  const store = announcementStore();
  const first: Announcement = {
    id: 'ann-1',
    title: 'First',
    body: 'Words',
    audience: 'host',
    important: true,
    by: 'staff-admin',
    createdAt: at,
    startsAt: at,
    endsAt: '2026-12-29T21:00:00.000Z',
  };
  const second: Announcement = {
    id: 'ann-2',
    title: 'Second',
    body: 'Words',
    audience: 'everyone',
    important: false,
    by: 'staff-admin',
    createdAt: at,
    startsAt: later,
  };
  await store.add(first);
  await store.add(second);
  expect(await store.all()).toEqual([second, first]);
  expect(await store.get('ann-1')).toEqual(first);
  expect(await store.get('nothing')).toBeUndefined();

  const tries = await Promise.all([
    store.withdraw('ann-1', 'staff-admin', later),
    store.withdraw('ann-1', 'staff-admin', later),
  ]);
  expect(tries.filter(Boolean)).toHaveLength(1);
  expect(await store.get('ann-1')).toEqual({
    ...first,
    withdrawnAt: later,
    withdrawnBy: 'staff-admin',
  });

  await store.markRead('member-layla', [], at);
  await store.markRead('member-layla', ['ann-2'], at);
  await store.markRead('member-layla', ['ann-2', 'ann-1'], later);
  await store.markRead('member-maryam', ['ann-2'], at);
  expect(await store.readsOf('member-layla')).toEqual(
    new Map([
      ['ann-2', at],
      ['ann-1', later],
    ]),
  );
  expect((await store.readersOf('ann-2')).sort()).toEqual(['member-layla', 'member-maryam']);

  await store.removeReadsOf('member-layla');
  expect(await store.readsOf('member-layla')).toEqual(new Map());
  // Reads go with the announcement they belong to.
  await db.delete(t.announcements).where(eq(t.announcements.id, 'ann-2'));
  expect(await store.readersOf('ann-2')).toEqual([]);
});

it('writes both steps to the audit log', async () => {
  const by: StaffMember = {
    id: 'staff-mariam',
    name: 'Mariam A.',
    role: 'supervisor',
    dutyUntil: '09:00',
  };
  const now = new Date(at);
  const result = await announce(
    by,
    {
      title: 'Log me',
      body: 'x',
      audience: 'everyone',
      important: false,
      day: '',
      time: '',
      lastDay: '',
    },
    now,
  );
  if (!result.ok) throw new Error(result.reason);
  expect(await withdrawAnnouncement(by, result.id, now)).toEqual({ ok: true });
  const rows = await db.select().from(t.auditLog).where(eq(t.auditLog.about, 'Log me'));
  expect(rows.map((r) => r.action).sort()).toEqual(['announced', 'withdrewNews']);
});
