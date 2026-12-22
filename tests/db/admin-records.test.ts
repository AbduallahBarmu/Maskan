import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { sampleAdminRecords } from '@/server/db/sample/admin';
import { seed } from '@/server/db/seed';
import { ban, putOnHold } from '@/server/services/admin/accounts';
import { chatOpenFor, openChatFor } from '@/server/services/admin/content';
import { getPost, restorePost, takeDownPost } from '@/server/services/admin/posts';
import { getAuditLog } from '@/server/services/admin/core';
import { assign } from '@/server/services/admin/ownership';
import { getCase, markIncident } from '@/server/services/admin/reports';
import { askAdmin, answerRequest, getRequests } from '@/server/services/admin/requests';
import { addNote, getUser } from '@/server/services/admin/users';
import { decideIdCheck, hasLooked, lookAtId } from '@/server/services/admin/verifications';
import { contentHidden } from '@/server/services/admin/visibility';
import { adminStore } from '@/server/store/admin';
import type { StaffMember } from '@/types/admin';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const now = new Date();
const moderator: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
  dutyUntil: '22:00',
};
const supervisor: StaffMember = {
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

describe('the admin console’s records in the database', () => {
  it('seeds the same records the unit tests keep in memory', async () => {
    const sample = sampleAdminRecords();
    const store = adminStore();
    expect((await store.staff()).map((s) => s.id).sort()).toEqual(
      sample.staff.map((s) => s.id).sort(),
    );
    expect((await store.idChecks()).map((c) => c.id).sort()).toEqual(
      sample.idChecks.map((c) => c.id).sort(),
    );
    expect(await store.decision('hold', 'member-selin')).toMatchObject({
      by: 'system',
      reason: 'suspectedMan',
      caseRef: 'RPT-0003',
    });
    expect(await store.decision('ban', 'member-rania')).toMatchObject({
      by: 'staff-mariam',
      blockIdentity: true,
    });
    expect((await store.rules()).triggerWords).toEqual(sample.rules.triggerWords);
    expect((await store.caseHistory()).get('report-3')?.map((e) => e.kind)).toEqual([
      'received',
      'markedUrgent',
      'paused',
    ]);
    expect((await store.assignments()).get('report-2')).toBe('staff-moderator');
    expect(await store.auditLog()).toHaveLength(sample.auditLog.length);
  });

  it('a trip and an event are taken down and restored', async () => {
    const { planStore } = await import('@/server/store/plans');
    const { eventStore } = await import('@/server/store/events');
    const plan = (await planStore().all()).find((p) => p.state === 'live' && !p.cancelled)!;
    const event = (await eventStore().all()).find((e) => e.state === 'live')!;
    for (const [kind, id] of [
      ['plan', plan.id],
      ['event', event.id],
    ] as const) {
      expect(await takeDownPost(moderator, kind, id, 'Why', now)).toEqual({ ok: true });
      expect((await adminStore().takenDown(kind)).get(id)).toEqual({
        by: moderator.id,
        at: now.toISOString(),
        reason: 'Why',
      });
      expect(await getPost(moderator, kind, id, now)).toMatchObject({ status: 'takenDown' });
      expect(await restorePost(moderator, kind, id, 'A mistake', now)).toEqual({ ok: true });
      const back = await getPost(moderator, kind, id, now);
      expect(back?.status).not.toBe('takenDown');
      expect(back?.decision).toBeUndefined();
      expect((await adminStore().takenDown(kind)).size).toBe(0);
    }
  });

  it('a case keeps its assignee, incident mark and history', async () => {
    expect(await assign(moderator, 'report-4', 'staff-admin', now)).toEqual({ ok: true });
    expect(await markIncident(supervisor, 'report-4', now)).toEqual({ ok: true });
    const view = await getCase('report-4', now);
    expect(view?.assignee).toBe('staff-admin');
    expect(view?.incident).toBe(true);
    expect(view?.history.map((e) => e.kind)).toEqual([
      'received',
      'markedUrgent',
      'assigned',
      'incident',
    ]);
  });

  it('a hold with hidden content, then a ban, replace each other', async () => {
    await putOnHold(
      moderator,
      'member-zeynep',
      {
        length: 'days7',
        reason: 'rules',
        message: 'We are looking at a report.',
        signOut: false,
        hideContent: true,
      },
      now,
    );
    expect(await contentHidden('member-zeynep')).toBe(true);
    expect(
      await ban(
        supervisor,
        'member-zeynep',
        { reason: 'fraud', blockIdentity: false, confirm: 'BAN' },
        now,
      ),
    ).toEqual({ ok: true });
    expect(await adminStore().decision('hold', 'member-zeynep')).toBeUndefined();
    expect(await adminStore().decision('ban', 'member-zeynep')).toMatchObject({
      by: 'staff-admin',
    });
  });

  it('an ID decision, a note and a logged chat read are kept', async () => {
    await decideIdCheck(moderator, 'idc-nur', { kind: 'approve', note: 'Married name' }, now);
    const nur = (await adminStore().idChecks()).find((c) => c.id === 'idc-nur');
    expect(nur).toMatchObject({ status: 'approved', decidedBy: 'staff-moderator' });

    await addNote(moderator, 'member-nur', 'Name differs: married name, checked.', now);
    const record = await getUser('member-nur', (id) => id);
    expect(record?.notes[0]).toMatchObject({ text: 'Name differs: married name, checked.' });

    expect(await chatOpenFor(moderator.id, 'thread-selin', now)).toBe(false);
    await openChatFor(moderator.id, 'thread-selin', now);
    expect(await chatOpenFor(moderator.id, 'thread-selin', now)).toBe(true);
    const later = new Date(now.getTime() + 31 * 60_000);
    expect(await chatOpenFor(moderator.id, 'thread-selin', later)).toBe(false);
  });

  it('a request and its answer are kept, and a second look opens the ID again', async () => {
    const ask = { kind: 'ban' as const, memberId: 'member-dina', reason: 'fraud' as const };
    expect(await askAdmin(moderator, { ...ask, note: 'Asked three women for money' }, now)).toEqual(
      { ok: true },
    );
    const [request] = await getRequests({ memberId: 'member-dina' });
    expect(request).toMatchObject({ ...ask, status: 'waiting', by: 'staff-moderator' });
    await answerRequest(supervisor, request.id, 'refused', 'Not enough yet', now);
    expect((await getRequests({ memberId: 'member-dina' }))[0]).toMatchObject({
      status: 'refused',
      answeredBy: 'staff-admin',
      answer: 'Not enough yet',
    });

    const later = new Date(now.getTime() + 31 * 60_000);
    await lookAtId(moderator, 'idc-nur', 'selfie', now);
    expect(await hasLooked(moderator.id, 'idc-nur', 'selfie', now)).toBe(true);
    expect(await hasLooked(moderator.id, 'idc-nur', 'selfie', later)).toBe(false);
    await lookAtId(moderator, 'idc-nur', 'selfie', later);
    expect(await hasLooked(moderator.id, 'idc-nur', 'selfie', later)).toBe(true);
  });

  it('the audit log only grows: the database refuses any change or deletion', async () => {
    const log = await getAuditLog({}, now);
    expect(log.some((e) => e.action === 'ban' && e.about === 'Zeynep')).toBe(true);
    await expect(db.execute(sql`update audit_log set reason = 'edited'`)).rejects.toThrow();
    await expect(db.execute(sql`delete from audit_log`)).rejects.toThrow();
    expect(await adminStore().auditLog()).toHaveLength(log.length);
  });
});
