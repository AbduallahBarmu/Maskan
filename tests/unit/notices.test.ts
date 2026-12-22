import { describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import { plans } from '@/server/db/sample/plans';
import { reports } from '@/server/db/sample/reports';
import { liftEndedHolds, liftHold, putOnHold, warn } from '@/server/services/admin/accounts';
import { decideAppeal } from '@/server/services/admin/appeals';
import { getCaseLetters, writeAboutCase, writeToMember } from '@/server/services/admin/letters';
import { makePlanPrivate, restorePost, takeDownPost } from '@/server/services/admin/posts';
import { closeCase, getCase } from '@/server/services/admin/reports';
import { getNotices, getUnreadNotices, markNoticeRead } from '@/server/services/notices';
import { deleteAccount, exportData } from '@/server/services/privacy';
import { appeal, fileReport, getAppeal, getHoldDetails } from '@/server/services/reports';
import { adminStore } from '@/server/store/admin';
import { noticeStore } from '@/server/store/notices';
import { reportStore } from '@/server/store/reports';
import type { StaffMember } from '@/types/admin';

const now = new Date();
const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
const moderator: StaffMember = {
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
const member = (id: string) => members.find((m) => m.id === id)!;
const hold = {
  length: 'days7' as const,
  reason: 'rules' as const,
  message: 'We are looking at your listing.',
  signOut: false,
  hideContent: false,
};
const latest = async (id: string) => (await getNotices(id))[0];

describe('what she is told about her account', () => {
  it('a hold: the words written for her and when it ends, then that it ended', async () => {
    expect(await putOnHold(moderator, 'member-noor', hold, now)).toEqual({ ok: true });
    expect(await latest('member-noor')).toMatchObject({
      kind: 'hold',
      text: hold.message,
      until: later(7).toISOString(),
    });
    expect(await getHoldDetails('member-noor')).toEqual({
      message: hold.message,
      until: later(7).toISOString(),
    });
    await liftEndedHolds(later(8));
    expect((await latest('member-noor')).kind).toBe('reopened');
    expect(await getHoldDetails('member-noor')).toBeNull();
  });

  it('an automatic hold after an urgent report, without saying who reported', async () => {
    const filed = await fileReport(
      member('member-layla'),
      { kind: 'member', memberId: 'member-aisha' },
      'safety',
      'She made me feel unsafe.',
      now,
    );
    expect(filed.ok).toBe(true);
    const notice = await latest('member-aisha');
    expect(notice.kind).toBe('hold');
    expect(JSON.stringify(notice)).not.toMatch(/Layla|RPT-|member-layla/);
  });

  it('a warning, and never the staff member or the case behind it', async () => {
    await warn(moderator, 'member-sena', '', now);
    const notice = await latest('member-sena');
    expect(notice).toMatchObject({
      kind: 'warning',
      text: 'Please follow the community guidelines.',
    });
    expect(Object.keys(notice)).not.toEqual(expect.arrayContaining(['by']));
    expect(Object.keys(notice)).not.toEqual(expect.arrayContaining(['reportId']));
  });

  it('a kept appeal is answered, and a later hold can be appealed again', async () => {
    const hatice = member('member-hatice');
    await putOnHold(moderator, hatice.id, hold, now);
    expect((await appeal(hatice, 'Please look again.', now)).ok).toBe(true);
    const sent = (await getAppeal(hatice.id))!;
    expect(await decideAppeal(admin, sent.id, 'keep', now)).toEqual({ ok: true });
    expect((await latest(hatice.id)).kind).toBe('appealKept');
    expect(await appeal(hatice, 'Again', now)).toMatchObject({ reason: 'already' });

    await liftHold(admin, hatice.id, 'Done', later(1));
    await putOnHold(moderator, hatice.id, hold, later(2));
    expect(await getAppeal(hatice.id)).toBeNull();
    expect((await appeal(hatice, 'A new one.', later(2))).ok).toBe(true);
    await liftHold(admin, hatice.id, 'Done', later(3));
  });
});

describe('what she is told about her trip', () => {
  it('taken down with the reason, restored, and shown only by link', async () => {
    const plan = plans.find((p) => p.id === 'cappadocia')!;
    await takeDownPost(moderator, 'plan', plan.id, 'It asks for payment.', now);
    expect(await latest(plan.posterId)).toMatchObject({
      kind: 'takenDown',
      text: 'It asks for payment.',
      title: plan.route.join(' → '),
      subject: { kind: 'plan', id: plan.id },
    });
    await restorePost(moderator, 'plan', plan.id, 'Staff only words', now);
    const restored = await latest(plan.posterId);
    expect(restored.kind).toBe('restored');
    // The reason for restoring is for staff.
    expect(restored.text).toBeUndefined();
    await makePlanPrivate(moderator, plan.id, now);
    expect((await latest(plan.posterId)).kind).toBe('linkOnly');
    const count = (await getNotices(plan.posterId)).length;
    await makePlanPrivate(moderator, plan.id, now);
    expect(await getNotices(plan.posterId)).toHaveLength(count);
  });
});

describe('staff write to a member', () => {
  it('needs words, not too many, and an account that exists', async () => {
    expect(await writeToMember(moderator, 'member-sena', ' ', now)).toMatchObject({
      reason: 'empty',
    });
    expect(await writeToMember(moderator, 'member-sena', 'x'.repeat(1001), now)).toMatchObject({
      reason: 'tooLong',
    });
    expect(await writeToMember(moderator, 'staff-admin', 'Hello', now)).toMatchObject({
      reason: 'notFound',
    });
    expect(await writeToMember(moderator, 'member-sena', ' Hello Sena ', now)).toEqual({
      ok: true,
    });
    expect(await latest('member-sena')).toMatchObject({ kind: 'message', text: 'Hello Sena' });
    expect((await adminStore().auditLog()).at(-1)).toMatchObject({
      action: 'messaged',
      about: 'Sena',
      staffId: moderator.id,
    });
  });

  it('from a case, to either side; the case shows it', async () => {
    const report = reports.find((r) => r.id === 'report-3')!;
    expect(await writeAboutCase(moderator, report.id, 'reporter', 'Are you safe?', now)).toEqual({
      ok: true,
    });
    expect((await latest(report.reporterId)).text).toBe('Are you safe?');
    expect((await getCase(report.id, now))?.history.at(-1)).toMatchObject({
      kind: 'messaged',
      detail: 'reporter',
    });
    expect(await getCaseLetters(report.id)).toMatchObject([
      { notice: { text: 'Are you safe?' }, name: member(report.reporterId).firstName },
    ]);
  });

  it('never tells an account who reported her, whatever the way', async () => {
    const report = (await reportStore().get('report-3'))!;
    const name = member(report.reporterId).firstName;
    const subject = report.subjectId!;
    const before = (await getNotices(subject)).length;
    for (const words of [`${name} told us`, `ask ${name.toUpperCase()}!`, `${name}'s report`]) {
      const refused = { ok: false, reason: 'namesReporter' };
      expect(await writeAboutCase(moderator, report.id, 'account', words, now)).toEqual(refused);
      expect(await writeToMember(moderator, subject, words, now)).toEqual(refused);
      expect(await warn(moderator, subject, words, now)).toEqual(refused);
      expect(await putOnHold(admin, subject, { ...hold, message: words }, now)).toEqual(refused);
    }
    expect(await getNotices(subject)).toHaveLength(before);
    // Part of another word is not her name.
    expect(await writeToMember(moderator, subject, `${name}xyz`, now)).toEqual({ ok: true });
  });

  it('a closed report is answered to the woman who sent it, and only to her', async () => {
    const report = (await reportStore().get('report-3'))!;
    const before = (await getNotices(report.subjectId!)).length;
    await closeCase(moderator, report.id, 'actionTaken', now);
    expect(await latest(report.reporterId)).toMatchObject({
      kind: 'reportActed',
      title: report.reference,
      subject: { kind: 'report', id: report.id },
    });
    expect(await getNotices(report.subjectId!)).toHaveLength(before);
  });
});

describe('reading and keeping', () => {
  it('only she can mark hers as read, once', async () => {
    await writeToMember(moderator, 'member-dina', 'Hello', now);
    const [{ id }] = await getUnreadNotices('member-dina');
    await markNoticeRead('member-layla', id, now);
    expect(await getUnreadNotices('member-dina')).toHaveLength(1);
    await markNoticeRead('member-dina', id, now);
    await markNoticeRead('member-dina', id, later(1));
    expect(await getUnreadNotices('member-dina')).toEqual([]);
    expect((await latest('member-dina')).readAt).toBe(now.toISOString());
  });

  it('is in her data copy without staff ids, and goes with her account', async () => {
    const dina = member('member-dina');
    const copy = JSON.stringify((await exportData(dina, now)).messagesFromMaskan);
    expect(copy).toContain('Hello');
    expect(copy).not.toContain('staff-');
    expect((await deleteAccount(dina, now)).ok).toBe(true);
    expect(await noticeStore().forMember(dina.id)).toEqual([]);
    // Nothing is written to an account that is gone.
    expect(await writeToMember(moderator, dina.id, 'Hello', now)).toMatchObject({
      reason: 'notFound',
    });
  });
});
