import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { normaliseContact } from '@/lib/account-rules';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { members as sample } from '@/server/db/sample/members';
import { memberStore } from '@/server/store/members';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('the database member store', () => {
  it('reads each member as the sample data has her', async () => {
    for (const want of sample) {
      const got = await memberStore().get(want.id);
      expect({ ...got, roles: [...(got?.roles ?? [])].sort() }, want.id).toEqual({
        ...want,
        // Deleted accounts keep no contact; no standing means active.
        contact: want.deletedAt ? '' : normaliseContact(want.contact),
        roles: [...want.roles].sort(),
        standing: want.standing ?? 'active',
        birthDate: want.birthDate ?? '',
        deletedAt: want.deletedAt ? new Date(want.deletedAt).toISOString() : undefined,
      });
    }
  });

  it('finds a member by email or phone, however it is written', async () => {
    expect((await memberStore().findByContact(' LAYLA@maskan.com '))?.id).toBe('member-layla');
    expect((await memberStore().findByContact('+90 555 000 00 01'))?.id).toBe('member-zeynep');
  });

  it('reads a list of members in one go', async () => {
    const found = await memberStore().getMany([
      'member-layla',
      'member-maryam',
      'nobody',
      undefined,
    ]);
    expect([...found.keys()].sort()).toEqual(['member-layla', 'member-maryam']);
  });

  it('saves the side she chose, and clears it', async () => {
    await memberStore().update('member-noor', { mode: 'organizer' });
    expect((await memberStore().get('member-noor'))?.mode).toBe('organizer');
    await memberStore().update('member-noor', { mode: undefined });
    expect((await memberStore().get('member-noor'))?.mode).toBeUndefined();
  });

  it('saves changes to her standing, tier, roles and profile', async () => {
    await memberStore().update('member-noor', {
      standing: 'onHold',
      tier: 'trusted',
      roles: ['traveler', 'host'],
      bio: 'New bio',
      homeCity: undefined,
    });
    expect(await memberStore().get('member-noor')).toMatchObject({
      standing: 'onHold',
      tier: 'trusted',
      roles: ['traveler', 'host'],
      bio: 'New bio',
      homeCity: undefined,
    });
  });
});
