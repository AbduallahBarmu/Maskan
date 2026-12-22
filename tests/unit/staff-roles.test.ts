import { describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import { reports } from '@/server/db/sample/reports';
import { ban, liftHold, putOnHold, reverseBan, warn } from '@/server/services/admin/accounts';
import { addTriggerWord, clearFlag, getFlagged, readChat } from '@/server/services/admin/content';
import { decideListing } from '@/server/services/admin/listings';
import { writeAboutCase, writeToMember } from '@/server/services/admin/letters';
import {
  decideEvent,
  getPost,
  keepPost,
  makePlanPrivate,
  restorePost,
  reviewPlan,
  takeDownPost,
} from '@/server/services/admin/posts';
import { assign } from '@/server/services/admin/ownership';
import { closeCase, getCase } from '@/server/services/admin/reports';
import { keepReview, removeReview, restoreReview } from '@/server/services/admin/reviews';
import { addShifts, getTeam, removeShift } from '@/server/services/admin/staff';
import { answerRequest, askAdmin, getRequests } from '@/server/services/admin/requests';
import {
  addNote,
  changeTier,
  deleteForMember,
  signOutEverywhere,
} from '@/server/services/admin/users';
import { decideIdCheck, hasLooked, lookAtId } from '@/server/services/admin/verifications';
import { adminStore } from '@/server/store/admin';
import type { StaffMember } from '@/types/admin';

// What each staff role may do, checked in the services: the screens only follow.
const now = new Date();
const admin: StaffMember = {
  id: 'staff-admin',
  name: 'Nadia K.',
  role: 'supervisor',
  dutyUntil: '17:00',
};
const moderator: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
  dutyUntil: '22:00',
};
const hold = {
  length: 'review' as const,
  reason: 'report' as const,
  message: 'On hold.',
  signOut: false,
  hideContent: false,
};
const banInput = { reason: 'fraud' as const, blockIdentity: true, confirm: 'BAN' };
const standing = (id: string) => members.find((m) => m.id === id)!.standing ?? 'active';

type Attempt = (by: StaffMember) => Promise<unknown>;
const refused = async (attempt: Promise<unknown>) => {
  const result = (await attempt) as { ok: boolean; reason?: string } | null;
  return result === null || ['notAllowed', 'needsAdmin'].includes(result.reason ?? '');
};

describe('every action, for each role', () => {
  // Made with ids that do not exist where they would change something: a role that may act
  // gets "not found", one that may not is refused before anything is looked up.
  const adminOnly: Record<string, Attempt> = {
    'hold for 30 days': (by) => putOnHold(by, 'nobody', { ...hold, length: 'days30' }, now),
    ban: (by) => ban(by, 'nobody', banInput, now),
    'reverse a ban': (by) => reverseBan(by, 'nobody', false, now),
    'change a tier': (by) => changeTier(by, 'nobody', 'trusted', 'Why', now),
    'delete an account': (by) => deleteForMember(by, 'nobody', now),
    'answer a request': (by) => answerRequest(by, 'nothing', 'refused', 'Why', now),
    'read a chat': (by) => readChat(by, 'thread-selin', now),
    'clear a flag': (by) => clearFlag(by, 'nothing', 'nothing', false, now),
    'plan a shift': (by) =>
      addShifts(
        by,
        'nobody',
        { day: '2030-01-01', from: '09:00', to: '17:00', repeat: 'once' },
        now,
      ),
    'remove a shift': (by) => removeShift(by, 'nothing', now),
    'see the team': async (by) => getTeam(by, now),
    'change the rules': (by) => addTriggerWord(by, `word ${by.role}`, now),
  };
  for (const [name, attempt] of Object.entries(adminOnly)) {
    it(`${name}: admins only`, async () => {
      expect(await refused(attempt(moderator))).toBe(true);
      expect(await refused(attempt(admin))).toBe(false);
    });
  }

  const both: Record<string, Attempt> = {
    'hold until review': (by) => putOnHold(by, 'nobody', hold, now),
    'hold for 7 days': (by) => putOnHold(by, 'nobody', { ...hold, length: 'days7' }, now),
    warn: (by) => warn(by, 'nobody', 'Text', now),
    'write to a member': (by) => writeToMember(by, 'nobody', 'Text', now),
    'write about a case': (by) => writeAboutCase(by, 'nothing', 'reporter', 'Text', now),
    'add a note': (by) => addNote(by, 'nobody', 'Text', now),
    'sign out everywhere': (by) => signOutEverywhere(by, 'nobody', now),
    'decide a report': (by) => closeCase(by, 'nothing', 'noRuleBroken', now),
    'decide an ID check': (by) => decideIdCheck(by, 'nothing', { kind: 'approve', note: '' }, now),
    'decide a listing': (by) => decideListing(by, 'nothing', { kind: 'reject', reason: 'x' }, now),
    'decide an event': (by) => decideEvent(by, 'nothing', true, '', now),
    'decide a trip': (by) => reviewPlan(by, 'nothing', true, '', now),
    'take a trip down': (by) => takeDownPost(by, 'plan', 'nothing', 'x', now),
    'take an event down': (by) => takeDownPost(by, 'event', 'nothing', 'x', now),
    'restore a post': (by) => restorePost(by, 'event', 'nothing', 'x', now),
    'keep a reported post': (by) => keepPost(by, 'plan', 'nothing', now),
    'show a trip only by link': (by) => makePlanPrivate(by, 'nothing', now),
    'take a case': (by) => assign(by, 'nothing', by.id, now),
    'remove a review': (by) => removeReview(by, 'nothing', 'x', now),
    'restore a review': (by) => restoreReview(by, 'nothing', 'x', now),
    'keep a reported review': (by) => keepReview(by, 'nothing', now),
    'ask an admin': (by) =>
      askAdmin(by, { kind: 'ban', memberId: 'nobody', reason: 'fraud', note: 'Why' }, now),
  };
  for (const [name, attempt] of Object.entries(both)) {
    it(`${name}: both roles`, async () => {
      expect(await refused(attempt(moderator))).toBe(false);
      expect(await refused(attempt(admin))).toBe(false);
    });
  }

  it('flagged messages are listed for admins only', async () => {
    expect((await getFlagged(admin, new Date())).length).toBeGreaterThan(0);
    expect(await getFlagged(moderator, new Date())).toEqual([]);
  });

  it("an admin's takedown is undone by an admin only", async () => {
    const id = 'cappadocia';
    expect(await takeDownPost(admin, 'plan', id, 'Why', now)).toEqual({ ok: true });
    expect((await getPost(moderator, 'plan', id, now))?.restoreBlocked).toBe('adminTakedown');
    expect(await restorePost(moderator, 'plan', id, 'Fine', now)).toEqual({
      ok: false,
      reason: 'adminTakedown',
    });
    expect(await restorePost(admin, 'plan', id, 'Fine', now)).toEqual({ ok: true });
  });
});

describe('staff accounts', () => {
  it('cannot be held, banned, warned, noted, signed out, re-tiered or deleted, by anyone', async () => {
    for (const by of [moderator, admin]) {
      for (const id of ['staff-admin', 'staff-moderator']) {
        const results = await Promise.all([
          putOnHold(by, id, hold, now),
          liftHold(by, id, 'Why', now),
          ban(by, id, banInput, now),
          warn(by, id, 'Text', now),
          writeToMember(by, id, 'Text', now),
          addNote(by, id, 'Text', now),
          signOutEverywhere(by, id, now),
          changeTier(by, id, 'trusted', 'Why', now),
          deleteForMember(by, id, now),
          askAdmin(by, { kind: 'ban', memberId: id, reason: 'fraud', note: 'Why' }, now),
        ]);
        expect(results.every((r) => !r.ok)).toBe(true);
        expect(standing(id)).toBe('active');
      }
    }
  });
});

describe('requests to an admin', () => {
  const ask = {
    kind: 'longHold' as const,
    memberId: 'member-noor',
    reason: 'rules' as const,
    note: 'Third report this month',
  };

  it('need a reason, and wait once', async () => {
    expect(await askAdmin(moderator, { ...ask, note: ' ' }, now)).toEqual({
      ok: false,
      reason: 'empty',
    });
    expect(await askAdmin(moderator, ask, now)).toEqual({ ok: true });
    expect(await askAdmin(moderator, ask, now)).toEqual({ ok: false, reason: 'asked' });
  });

  it('a 30-day hold is approved by an admin putting it on', async () => {
    expect((await putOnHold(moderator, 'member-noor', hold, now)).ok).toBe(true);
    const [request] = await getRequests({ memberId: 'member-noor' });
    expect(await answerRequest(admin, request.id, 'handled', 'Yes', now)).toMatchObject({
      reason: 'notAllowed',
    });
    // A moderator cannot replace the hold; an admin turns it into 30 days.
    expect(await putOnHold(moderator, 'member-noor', hold, now)).toMatchObject({
      reason: 'already',
    });
    expect((await putOnHold(admin, 'member-noor', { ...hold, length: 'days30' }, now)).ok).toBe(
      true,
    );
    expect((await getRequests({ memberId: 'member-noor' }))[0]).toMatchObject({
      status: 'approved',
      answeredBy: admin.id,
    });
  });

  it("only an admin lifts an admin's hold, and always with a reason", async () => {
    expect(await liftHold(moderator, 'member-noor', 'All good', now)).toEqual({
      ok: false,
      reason: 'adminHold',
    });
    expect(await liftHold(admin, 'member-noor', ' ', now)).toEqual({ ok: false, reason: 'empty' });
    expect((await liftHold(admin, 'member-noor', 'All good', now)).ok).toBe(true);
    expect(standing('member-noor')).toBe('active');
  });

  it('a refusal says why, once, and is logged', async () => {
    await askAdmin(moderator, { kind: 'case', reportId: 'report-3', note: 'Unsure' }, now);
    const [request] = await getRequests({ reportId: 'report-3' });
    expect(await answerRequest(admin, request.id, 'refused', '', now)).toMatchObject({
      reason: 'empty',
    });
    expect((await answerRequest(admin, request.id, 'refused', 'You can decide', now)).ok).toBe(
      true,
    );
    expect(await answerRequest(admin, request.id, 'refused', 'Again', now)).toMatchObject({
      reason: 'decided',
    });
    expect((await getCase('report-3', now))?.history.map((e) => e.kind)).toEqual(
      expect.arrayContaining(['toSupervisor', 'answered']),
    );
    expect((await adminStore().auditLog()).at(-1)).toMatchObject({ action: 'answeredRequest' });
  });
});

describe('dismissing a report', () => {
  it('lifts the hold it caused, and says so on the case', async () => {
    expect(standing('member-rabia')).toBe('onHold');
    expect((await closeCase(moderator, 'report-4', 'noRuleBroken', now)).ok).toBe(true);
    expect(standing('member-rabia')).toBe('active');
    expect((await getCase('report-4', now))?.history.map((e) => e.kind)).toContain('liftedHold');
  });

  it('keeps the hold while another urgent report about her is open', async () => {
    const first = reports.find((r) => r.id === 'report-3')!;
    reports.push({ ...first, id: 'report-extra', reference: 'RPT-9999', status: 'open' });
    await closeCase(moderator, 'report-3', 'noRuleBroken', now);
    expect(standing('member-selin')).toBe('onHold');
    expect((await adminStore().decision('hold', 'member-selin'))?.caseRef).toBe('RPT-9999');
    await closeCase(moderator, 'report-extra', 'noRuleBroken', now);
    expect(standing('member-selin')).toBe('active');
  });
});

describe('looks and assignments', () => {
  it('an ID photo closes again 30 minutes after the look', async () => {
    const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
    expect(await hasLooked(moderator.id, 'idc-nur', 'id', now)).toBe(false);
    await lookAtId(moderator, 'idc-nur', 'id', now);
    expect(await hasLooked(moderator.id, 'idc-nur', 'id', at(29))).toBe(true);
    expect(await hasLooked(admin.id, 'idc-nur', 'id', now)).toBe(false);
    expect(await hasLooked(moderator.id, 'idc-nur', 'id', at(30))).toBe(false);
  });

  it('a case goes only to someone on the staff list', async () => {
    expect((await assign(moderator, 'report-2', 'member-layla', now)).ok).toBe(false);
  });
});
