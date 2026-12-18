import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { alertStore } from '@/server/store/alerts';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('alerts in the database', () => {
  it('adds once, keeps what is known, and removes', async () => {
    const at = new Date().toISOString();
    const alert = { memberId: 'member-layla', kind: 'stay' as const, city: 'Cairo', createdAt: at };
    await alertStore().add({ ...alert, known: ['a'] });
    await alertStore().add({ ...alert, known: ['other'] });
    expect(await alertStore().forMember('member-layla')).toEqual([{ ...alert, known: ['a'] }]);
    await alertStore().setKnown('member-layla', 'stay', 'Cairo', ['a', 'b']);
    expect((await alertStore().forMember('member-layla'))[0].known).toEqual(['a', 'b']);
    await alertStore().remove('member-layla', 'stay', 'Cairo');
    expect(await alertStore().forMember('member-layla')).toEqual([]);
  });
});
