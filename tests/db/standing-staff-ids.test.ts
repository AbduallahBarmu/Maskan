import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { accountDecisions, idChecks, staff, userRoles, users } from '@/server/db/schema';
import { seed } from '@/server/db/seed';
import { liftEndedHolds, putOnHold } from '@/server/services/admin/accounts';
import { adminStore } from '@/server/store/admin';
import { memberStore } from '@/server/store/members';
import type { StaffMember } from '@/types/admin';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const elif: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
  dutyUntil: '22:00',
};
const now = new Date();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

const standing = async (id: string) =>
  (await db.select({ s: users.standing }).from(users).where(eq(users.id, id)))[0].s;
const holdRecord = async (id: string) =>
  db.select().from(accountDecisions).where(eq(accountDecisions.memberId, id));

describe('standing and its hold record, in the database', () => {
  it('a hold writes both, and a 7-day hold ends on its own', async () => {
    const week = {
      length: 'days7' as const,
      reason: 'report' as const,
      message: 'On hold.',
      signOut: false,
      hideContent: false,
    };
    expect((await putOnHold(elif, 'member-noor', week, now)).ok).toBe(true);
    expect(await standing('member-noor')).toBe('onHold');
    expect(await holdRecord('member-noor')).toHaveLength(1);

    expect(await liftEndedHolds(new Date(now.getTime() + 8 * 86_400_000))).toBe(1);
    expect(await standing('member-noor')).toBe('active');
    expect(await holdRecord('member-noor')).toHaveLength(0);
  });

  it('nothing changes when one half fails', async () => {
    await expect(
      adminStore().changeStanding('member-noor', 'onHold', {
        // The hold record cannot be written (no valid time): the standing change is undone.
        set: {
          kind: 'hold',
          decision: { by: 'x', at: 'not a time', reason: 'report' },
        },
      }),
    ).rejects.toThrow();
    expect(await standing('member-noor')).toBe('active');
  });
});

describe('the staff list owns staff roles', () => {
  it('adding her gives her account the matching role, and changing it swaps the role', async () => {
    const layla = { id: 'member-layla', name: 'Layla A.', dutyUntil: '20:00' };
    await adminStore().saveStaff({ ...layla, role: 'moderator' });
    const roles = async () =>
      (await db.select().from(userRoles).where(eq(userRoles.userId, 'member-layla')))
        .map((r) => r.role)
        .sort();
    expect(await roles()).toEqual(['moderator', 'traveler']);
    await adminStore().saveStaff({ ...layla, role: 'supervisor' });
    expect(await roles()).toEqual(['admin', 'traveler']);
    const [row] = await db.select().from(staff).where(eq(staff.id, 'member-layla'));
    expect(row).toMatchObject({ role: 'supervisor', dutyUntil: '20:00' });
    expect((await memberStore().get('member-layla'))?.roles).toContain('admin');
  });

  it('refuses someone without an account', async () => {
    await expect(
      adminStore().saveStaff({ id: 'nobody', name: 'N', role: 'moderator', dutyUntil: '09:00' }),
    ).rejects.toThrow();
  });
});

describe('an ID check by a person, in the database', () => {
  it('is stored without vendor scores and read back the same', async () => {
    const check = {
      id: '11111111-2222-4333-8444-555555555555',
      memberId: 'member-nur',
      reason: 'person' as const,
      submittedAt: now.toISOString(),
      status: 'waiting' as const,
      rejections: 0,
    };
    await adminStore().saveIdCheck(check);
    const [row] = await db.select().from(idChecks).where(eq(idChecks.id, check.id));
    expect(row.faceMatch).toBeNull();
    expect(row.country).toBeNull();
    const back = (await adminStore().idChecks()).find((c) => c.id === check.id);
    expect(back).toEqual(check);
    await adminStore().saveIdCheck({
      ...check,
      status: 'rejected',
      appeal: 'Please look again.',
      firstDecidedBy: 'staff-moderator',
      photosRemovedAt: now.toISOString(),
    });
    expect((await adminStore().idChecks()).find((c) => c.id === check.id)).toMatchObject({
      appeal: 'Please look again.',
      firstDecidedBy: 'staff-moderator',
      photosRemovedAt: now.toISOString(),
    });
  });
});
