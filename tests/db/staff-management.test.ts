import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import * as t from '@/server/db/schema';
import { seed } from '@/server/db/seed';
import { audit, getAuditLog } from '@/server/services/admin/core';
import { adminStore } from '@/server/store/admin';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const now = new Date();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

const rolesOf = async (id: string) =>
  (await db.select({ role: t.userRoles.role }).from(t.userRoles).where(eq(t.userRoles.userId, id)))
    .map((r) => r.role)
    .sort();

describe('staff and permissions in the database', () => {
  it('keeps only the settings that differ', async () => {
    const store = adminStore();
    await store.savePermissions('moderator', [
      { permission: 'ban', allowed: true },
      { permission: 'hold', allowed: false },
    ]);
    await store.savePermissions('moderator', [{ permission: 'hold', allowed: null }]);
    await store.savePermissions('moderator', [{ permission: 'ban', allowed: true }]);
    expect(await store.permissionChanges()).toEqual([
      { role: 'moderator', permission: 'ban', allowed: true },
    ]);
    await store.savePermissions('moderator', [{ permission: 'ban', allowed: null }]);
    expect(await store.permissionChanges()).toEqual([]);
  });

  it('two owners who remove each other at once leave one', async () => {
    const store = adminStore();
    const mariam = (await store.staff()).find((s) => s.id === 'staff-mariam')!;
    expect(await store.saveStaff({ ...mariam, role: 'owner' })).toBe(true);
    const results = await Promise.all([
      store.removeStaff('staff-mariam', now),
      store.removeStaff('staff-admin', now),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, reason: 'lastOwner' }]);
    expect((await store.staff()).filter((s) => s.role === 'owner')).toHaveLength(1);
  });

  it('removing her ends her sessions, second step and shifts, and frees her cases', async () => {
    const store = adminStore();
    const id = 'staff-moderator';
    await db.insert(t.sessions).values({
      token: crypto.randomUUID(),
      userId: id,
      expiresAt: new Date(now.getTime() + 3_600_000),
    });
    await db.insert(t.staffSecondSteps).values({ userId: id, secret: 'x', confirmedAt: now });
    expect(await store.removeStaff(id, now)).toEqual({ ok: true, cases: ['report-2'] });
    expect(await rolesOf(id)).toEqual([]);
    expect(await db.select().from(t.sessions).where(eq(t.sessions.userId, id))).toEqual([]);
    expect(
      await db.select().from(t.staffSecondSteps).where(eq(t.staffSecondSteps.userId, id)),
    ).toEqual([]);
    expect((await store.shifts(now)).filter((s) => s.staffId === id)).toEqual([]);
    expect((await store.assignments()).get('report-2')).toBeUndefined();
    expect((await store.everyStaff()).find((s) => s.id === id)?.leftAt).toBeTruthy();
    // She can come back later, as the same person.
    expect(
      await store.saveStaff({ id, name: 'Elif S.', role: 'moderator', dutyUntil: '17:00' }),
    ).toBe(true);
    expect((await store.staff()).map((s) => s.id)).toContain(id);
    expect(await rolesOf(id)).toEqual(['moderator']);
  });

  it('the audit log keeps its link and filters by day in Istanbul', async () => {
    const link = { kind: 'member', id: 'member-layla' } as const;
    // 23:30 in Istanbul on the 10th; 00:30 on the 11th.
    await audit('staff-admin', 'note', 'Day test', 'a', new Date('2025-03-10T20:30:00Z'), link);
    await audit('staff-admin', 'note', 'Day test', 'b', new Date('2025-03-10T21:30:00Z'));
    const on = (from?: string, to?: string) =>
      getAuditLog({ about: 'Day test', from, to }).then((l) => l.map((e) => e.reason));
    expect(await on('2025-03-10', '2025-03-10')).toEqual(['a']);
    expect(await on('2025-03-11')).toEqual(['b']);
    expect(await on(undefined, '2025-03-10')).toEqual(['a']);
    expect((await getAuditLog({ about: 'Day test', to: '2025-03-10' }))[0].link).toEqual(link);
  });
});
