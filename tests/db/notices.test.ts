import { afterAll, beforeAll, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { noticeStore } from '@/server/store/notices';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const at = '2026-12-22T10:00:00.000Z';

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

it('keeps what she was told, newest first, and when she read it', async () => {
  const store = noticeStore();
  const full = {
    id: 'ntc-1',
    memberId: 'member-layla',
    kind: 'hold' as const,
    at,
    by: 'staff-admin',
    text: 'On hold.',
    title: 'Title',
    subject: { kind: 'plan' as const, id: 'cappadocia' },
    until: '2026-12-29T10:00:00.000Z',
    reportId: 'report-1',
  };
  const second = {
    id: 'ntc-2',
    memberId: 'member-layla',
    kind: 'reopened' as const,
    at,
    by: 'system',
  };
  await store.add(full);
  // Written at the same moment: the later one still comes first.
  await store.add(second);
  expect(await store.forMember('member-layla')).toEqual([second, full]);
  expect(await store.aboutReport('report-1')).toEqual([full]);

  await store.markRead('member-maryam', 'ntc-1', at);
  expect((await store.forMember('member-layla'))[1].readAt).toBeUndefined();
  await store.markRead('member-layla', 'ntc-1', at);
  await store.markRead('member-layla', 'ntc-1', '2026-12-30T10:00:00.000Z');
  expect((await store.forMember('member-layla'))[1].readAt).toBe(at);

  await store.removeOf('member-layla');
  expect(await store.forMember('member-layla')).toEqual([]);
});
