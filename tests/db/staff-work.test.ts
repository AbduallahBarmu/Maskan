import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { decideAppeal } from '@/server/services/admin/appeals';
import { assign } from '@/server/services/admin/ownership';
import { getStaffReview, removeReview, restoreReview } from '@/server/services/admin/reviews';
import { addShifts, removeShift } from '@/server/services/admin/staff';
import { getWork } from '@/server/services/admin/work';
import { getNotices } from '@/server/services/notices';
import { appealDecision, getDecisionAppeal } from '@/server/services/reports';
import { adminStore } from '@/server/store/admin';
import { memberStore } from '@/server/store/members';
import { reviewStore } from '@/server/store/reviews';
import type { StaffMember } from '@/types/admin';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const now = new Date();
const elif: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
  dutyUntil: '22:00',
};
const admin: StaffMember = {
  id: 'staff-admin',
  name: 'Nadia K.',
  role: 'supervisor',
  dutyUntil: '17:00',
};

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('owners, shifts and removed reviews in the database', () => {
  it('two people who take a case at once cannot both get it', async () => {
    const store = adminStore();
    const won = await Promise.all([
      store.assign('report-4', elif.id, undefined),
      store.assign('report-4', admin.id, undefined),
    ]);
    expect(won.filter(Boolean)).toHaveLength(1);
    const owner = (await store.assignments()).get('report-4');
    expect(owner).toBe(won[0] ? elif.id : admin.id);
    expect(await assign(admin, 'report-4', null, now)).toEqual({ ok: true });
    expect((await store.assignments()).has('report-4')).toBe(false);
    expect((await store.caseHistory()).get('report-4')?.at(-1)?.kind).toBe('released');
  });

  it('two overlapping shifts planned at once: one is kept', async () => {
    const day = new Date(now.getTime() + 40 * 86_400_000).toISOString().slice(0, 10);
    const input = { day, from: '09:00', to: '17:00', repeat: 'once' as const };
    const before = (await adminStore().shifts(now)).length;
    const results = await Promise.all([
      addShifts(admin, elif.id, input, now),
      addShifts(admin, elif.id, { ...input, from: '12:00' }, now),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const shifts = await adminStore().shifts(now);
    expect(shifts).toHaveLength(before + 1);
    expect(await removeShift(admin, shifts.at(-1)!.id, now)).toEqual({ ok: true });
    expect(await adminStore().shifts(now)).toHaveLength(before);
  });

  it('a removal keeps who, when and why, and a restore clears them', async () => {
    const before = await reviewStore().get('review-1');
    expect(await removeReview(admin, 'review-1', 'Names an address', now)).toEqual({ ok: true });
    expect(await reviewStore().get('review-1')).toEqual({
      ...before,
      removed: true,
      removal: { by: admin.id, at: now.toISOString(), reason: 'Names an address' },
    });
    expect((await getStaffReview(elif, 'review-1', now))?.restoreBlocked).toBe('adminTakedown');
    expect(await restoreReview(admin, 'review-1', 'Fine', now)).toEqual({ ok: true });
    expect(await reviewStore().get('review-1')).toEqual(before);
  });

  it('an appeal about a removed review is stored, answered and puts it back', async () => {
    const before = await reviewStore().get('review-1');
    const aisha = (await memberStore().get('member-aisha'))!;
    await removeReview(elif, 'review-1', 'Names an address', now);
    expect(await appealDecision(aisha, 'review', 'review-1', 'Only a street', now)).toEqual({
      ok: true,
    });
    const appeal = (await getDecisionAppeal(aisha.id, 'review', 'review-1'))!;
    expect(await decideAppeal(admin, appeal.id, 'lift', now)).toEqual({ ok: true });
    expect(await reviewStore().get('review-1')).toEqual(before);
    expect((await getNotices(aisha.id)).map((n) => [n.kind, n.subject])).toContainEqual([
      'appealUpheld',
      { kind: 'review', id: 'review-1' },
    ]);
  });

  it('my work reads every queue', async () => {
    const { todo } = (await getWork(admin, now)).tabs;
    const kinds = new Set(todo.map((i) => i.kind));
    for (const kind of ['report', 'idCheck', 'listing', 'dispute', 'flagged'] as const) {
      expect(kinds, kind).toContain(kind);
    }
  });
});
