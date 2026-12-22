import { beforeEach, describe, expect, it } from 'vitest';
import { sampleAdminRecords } from '@/server/db/sample/admin';
import { events, eventsHeldBefore, noShows, rsvps } from '@/server/db/sample/events';
import { reports as sampleReports } from '@/server/db/sample/reports';
import { reviews as sampleReviews } from '@/server/db/sample/reviews';
import { decideAppeal, getAppeals } from '@/server/services/admin/appeals';
import { writeAboutCase } from '@/server/services/admin/letters';
import { assign, claimCase, mayReassign } from '@/server/services/admin/ownership';
import { keepPost, takeDownPost } from '@/server/services/admin/posts';
import { closeCase, getCase, markIncident, setStatus } from '@/server/services/admin/reports';
import {
  getReviewsBy,
  getStaffReview,
  keepReview,
  removeReview,
  restoreReview,
} from '@/server/services/admin/reviews';
import { addShifts, getDuty, getTeam, removeShift } from '@/server/services/admin/staff';
import { getWork } from '@/server/services/admin/work';
import { exportData } from '@/server/services/privacy';
import { getNotices } from '@/server/services/notices';
import { appealDecision, getDecisionAppeal } from '@/server/services/reports';
import {
  deleteReview,
  editReview,
  getRatings,
  getReviewsAbout,
  getWrittenReviews,
} from '@/server/services/reviews';
import { adminStore, memoryAdminStore, setAdminStore } from '@/server/store/admin';
import { memoryEventStore, setEventStore } from '@/server/store/events';
import { memberStore } from '@/server/store/members';
import { memoryReportStore, reportStore, setReportStore } from '@/server/store/reports';
import { memoryReviewStore, setReviewStore } from '@/server/store/reviews';
import type { Shift, StaffMember } from '@/types/admin';
import type { Report, ReportTarget } from '@/types/report';

const now = new Date();
const staff = (id: string, role: StaffMember['role']): StaffMember => ({
  id,
  name: id,
  role,
  dutyUntil: '22:00',
});
const admin = staff('staff-admin', 'supervisor');
const elif = staff('staff-moderator', 'moderator');
const zehra = staff('staff-zehra', 'moderator');

const shift = (staffId: string, from: number, to: number): Shift => ({
  id: `shift-${staffId}-${from}`,
  staffId,
  start: new Date(now.getTime() + from * 3_600_000).toISOString(),
  end: new Date(now.getTime() + to * 3_600_000).toISOString(),
  addedBy: 'staff-admin',
});

const report = (id: string, target: ReportTarget, over: Partial<Report> = {}): Report => ({
  ...sampleReports[0],
  id,
  reference: id.toUpperCase(),
  target,
  reporterId: 'member-layla',
  subjectId: 'member-aisha',
  category: 'rules',
  urgent: false,
  status: 'open',
  outcome: undefined,
  createdAt: new Date(now.getTime() - 3_600_000).toISOString(),
  ...over,
});

beforeEach(() => {
  setAdminStore(
    memoryAdminStore({
      ...sampleAdminRecords(),
      staff: [admin, elif, zehra],
      shifts: [shift(elif.id, -1, 2), shift(zehra.id, -1, 2)],
      assignments: {},
    }),
  );
  setReviewStore(memoryReviewStore(structuredClone(sampleReviews)));
  setEventStore(memoryEventStore(structuredClone(events), rsvps, noShows, eventsHeldBefore));
  setReportStore(
    memoryReportStore(
      [
        report('rpt-review', { kind: 'review', reviewId: 'review-1' }),
        report('rpt-member', { kind: 'member', memberId: 'member-aisha' }),
        report(
          'rpt-late',
          { kind: 'member', memberId: 'member-aisha' },
          {
            createdAt: new Date(now.getTime() - 30 * 3_600_000).toISOString(),
          },
        ),
        report(
          'rpt-urgent',
          { kind: 'member', memberId: 'member-aisha' },
          {
            category: 'safety',
            urgent: true,
          },
        ),
      ],
      [],
    ),
  );
});

const owner = async (id: string) => (await adminStore().assignments()).get(id);

describe('one owner per case', () => {
  it('whoever acts first has it, and a colleague is refused everywhere', async () => {
    expect(await setStatus(elif, 'rpt-member', 'investigating', now)).toEqual({ ok: true });
    expect(await owner('rpt-member')).toBe(elif.id);
    const owned = { ok: false, reason: 'owned' };
    expect(await setStatus(zehra, 'rpt-member', 'open', now)).toEqual(owned);
    expect(await markIncident(zehra, 'rpt-member', now)).toEqual(owned);
    expect(await closeCase(zehra, 'rpt-member', 'noRuleBroken', now)).toEqual(owned);
    expect(await writeAboutCase(zehra, 'rpt-member', 'reporter', 'Hello', now)).toEqual(owned);
    expect(await assign(zehra, 'rpt-member', zehra.id, now)).toEqual(owned);
    expect((await getCase('rpt-member', now, zehra))?.locked).toBe(true);
    expect((await getCase('rpt-member', now, elif))?.locked).toBe(false);
    expect((await reportStore().get('rpt-member'))?.status).toBe('investigating');
  });

  it('a message that is not sent does not take the case', async () => {
    expect((await writeAboutCase(elif, 'rpt-member', 'reporter', ' ', now)).ok).toBe(false);
    expect(await owner('rpt-member')).toBeUndefined();
    expect((await writeAboutCase(elif, 'rpt-member', 'reporter', 'Thank you', now)).ok).toBe(true);
    expect(await owner('rpt-member')).toBe(elif.id);
  });

  it('is handed over or given back by its owner', async () => {
    await claimCase(elif, 'rpt-member', now);
    expect(await assign(elif, 'rpt-member', zehra.id, now)).toEqual({ ok: true });
    expect(await owner('rpt-member')).toBe(zehra.id);
    expect(await assign(zehra, 'rpt-member', null, now)).toEqual({ ok: true });
    expect(await owner('rpt-member')).toBeUndefined();
    const kinds = (await getCase('rpt-member', now))?.history.map((e) => e.kind);
    expect(kinds).toEqual(['received', 'assigned', 'assigned', 'released']);
  });

  it('an admin steps in without taking it', async () => {
    await claimCase(elif, 'rpt-member', now);
    expect(await markIncident(admin, 'rpt-member', now)).toEqual({ ok: true });
    expect(await owner('rpt-member')).toBe(elif.id);
    expect(await assign(admin, 'rpt-member', admin.id, now)).toEqual({ ok: true });
  });

  it('is free to take over once its owner is off duty', async () => {
    await claimCase(elif, 'rpt-urgent', now);
    const later = new Date(now.getTime() + 2.5 * 3_600_000);
    expect(await mayReassign(zehra, 'rpt-urgent', now)).toBe(false);
    expect((await getWork(zehra, now)).tabs.todo.map((i) => i.id)).not.toContain('rpt-urgent');
    // Still hers until someone takes it, so two people never act on it unseen.
    expect(await closeCase(zehra, 'rpt-urgent', 'noRuleBroken', later)).toEqual({
      ok: false,
      reason: 'owned',
    });
    expect((await getWork(zehra, later)).tabs.todo[0].id).toBe('rpt-urgent');
    expect(await assign(zehra, 'rpt-urgent', zehra.id, later)).toEqual({ ok: true });
  });

  it('goes to one of two people who take it at once', async () => {
    expect(await adminStore().assign('rpt-member', elif.id, undefined)).toBe(true);
    expect(await adminStore().assign('rpt-member', zehra.id, undefined)).toBe(false);
    expect(await owner('rpt-member')).toBe(elif.id);
  });

  it('a case of someone who left the team is nobody’s', async () => {
    await adminStore().assign('rpt-member', 'staff-gone', undefined);
    expect((await getCase('rpt-member', now))?.assignee).toBeUndefined();
    expect(await claimCase(elif, 'rpt-member', now)).toEqual({ ok: true });
    expect(await owner('rpt-member')).toBe(elif.id);
  });

  it('a closed case does not change hands', async () => {
    await closeCase(elif, 'rpt-member', 'noRuleBroken', now);
    expect(await owner('rpt-member')).toBe(elif.id);
    expect(await assign(elif, 'rpt-member', zehra.id, now)).toEqual({
      ok: false,
      reason: 'closed',
    });
  });

  it('a trip or event a colleague’s case is about is hers to decide too', async () => {
    const event = events.find((e) => e.state === 'live')!;
    await reportStore().insert(
      report('rpt-event', { kind: 'event', eventId: event.id }, { subjectId: event.organizerId }),
    );
    await claimCase(elif, 'rpt-event', now);
    const owned = { ok: false, reason: 'owned' };
    expect(await takeDownPost(zehra, 'event', event.id, 'Why', now)).toEqual(owned);
    expect(await keepPost(zehra, 'event', event.id, now)).toEqual(owned);
    expect(await keepPost(elif, 'event', event.id, now)).toEqual({ ok: true });
  });
});

describe('my work', () => {
  it('puts urgent reports first, then the closest deadline, then what has none', async () => {
    const { todo } = (await getWork(admin, now)).tabs;
    expect(todo[0].id).toBe('rpt-urgent');
    const rest = todo.filter((i) => !i.urgent);
    const withLimit = rest.filter((i) => i.left);
    expect(rest.slice(0, withLimit.length)).toEqual(withLimit);
    const minutes = withLimit.map((i) => i.left!.minutes);
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    // 24 hours, as the report page tells members.
    expect(todo.find((i) => i.id === 'rpt-late')!.left!.minutes).toBeLessThan(0);
    expect(todo.find((i) => i.id === 'rpt-member')!.left!.minutes).toBeGreaterThan(22 * 60);
  });

  it('separates her cases from a colleague’s', async () => {
    await claimCase(elif, 'rpt-member', now);
    const ids = (list: { id: string }[]) => list.map((i) => i.id);
    const hers = (await getWork(elif, now)).tabs;
    expect(ids(hers.mine)).toEqual(['rpt-member']);
    expect(ids(hers.todo)).toContain('rpt-member');
    const others = (await getWork(zehra, now)).tabs;
    expect(ids(others.others)).toEqual(['rpt-member']);
    expect(ids(others.todo)).not.toContain('rpt-member');
  });

  it('shows a moderator nothing only an admin decides', async () => {
    const kinds = new Set((await getWork(elif, now)).tabs.todo.map((i) => i.kind));
    expect(kinds.has('flagged')).toBe(false);
    expect(kinds.has('request')).toBe(false);
    const adminKinds = new Set((await getWork(admin, now)).tabs.todo.map((i) => i.kind));
    expect(adminKinds.has('flagged')).toBe(true);
  });
});

describe('reviews', () => {
  const aboutMaryam = async () =>
    (await getReviewsAbout('member-maryam', now)).map((v) => v.review.id);

  it('removed: hidden, out of the rating, reports closed, and the writer is told why', async () => {
    const before = (await getRatings(now)).about('member-maryam', 'host').count;
    expect(await aboutMaryam()).toContain('review-1');
    expect(await removeReview(elif, 'review-1', ' ', now)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await removeReview(elif, 'review-1', 'It names a home address.', now)).toEqual({
      ok: true,
    });
    expect(await aboutMaryam()).not.toContain('review-1');
    expect((await getRatings(now)).about('member-maryam', 'host').count).toBe(before - 1);
    expect((await reportStore().get('rpt-review'))?.status).toBe('resolved');
    const told = (await getNotices('member-aisha')).find((n) => n.kind === 'reviewRemoved');
    expect(told).toMatchObject({ text: 'It names a home address.', title: 'Maryam' });
    const written = (await getWrittenReviews('member-aisha', now))[0];
    expect(written).toMatchObject({ removedReason: 'It names a home address.', editHoursLeft: 0 });
    expect(JSON.stringify(written)).not.toContain(elif.id);
    const aisha = (await memberStore().get('member-aisha'))!;
    expect(JSON.stringify((await exportData(aisha, now)).reviewsWritten)).not.toContain(elif.id);
  });

  it('the answer to a removed review stays published', async () => {
    await removeReview(elif, 'review-1', 'Why', now);
    expect((await getReviewsAbout('member-aisha', now)).map((v) => v.review.id)).toContain(
      'review-2',
    );
  });

  it('removed, its writer cannot change or delete it', async () => {
    setReviewStore(
      memoryReviewStore([
        {
          ...structuredClone(sampleReviews[0]),
          createdAt: now.toISOString(),
          removed: true,
          removal: { by: elif.id, at: now.toISOString(), reason: 'Why' },
        },
      ]),
    );
    const aisha = (await memberStore().get('member-aisha'))!;
    const words = { rating: 5, again: true, text: 'New words' };
    expect(await editReview(aisha, 'review-1', words, now)).toEqual({
      ok: false,
      reason: 'locked',
    });
    expect(await deleteReview(aisha, 'review-1', now)).toEqual({ ok: false, reason: 'locked' });
  });

  it('restored: back as it was, with a reason; an admin’s removal only by an admin', async () => {
    await removeReview(admin, 'review-1', 'Why', now);
    expect((await getStaffReview(elif, 'review-1', now))?.restoreBlocked).toBe('adminTakedown');
    expect(await restoreReview(elif, 'review-1', 'Fine', now)).toEqual({
      ok: false,
      reason: 'adminTakedown',
    });
    expect((await restoreReview(admin, 'review-1', '', now)).ok).toBe(false);
    expect(await restoreReview(admin, 'review-1', 'It was fine', now)).toEqual({ ok: true });
    expect(await aboutMaryam()).toContain('review-1');
    const view = await getStaffReview(admin, 'review-1', now);
    expect(view).toMatchObject({ status: 'published', removal: undefined });
    expect(view?.review.text).toBe(sampleReviews[0].text);
  });

  it('kept: the reports close, and it stays', async () => {
    expect(await keepReview(elif, 'review-1', now)).toEqual({ ok: true });
    expect((await reportStore().get('rpt-review'))?.status).toBe('dismissed');
    expect(await aboutMaryam()).toContain('review-1');
    expect(await keepReview(elif, 'review-1', now)).toEqual({ ok: false, reason: 'noReports' });
  });

  it('a colleague’s case, or the reporter’s name in the reason, stops it', async () => {
    await claimCase(elif, 'rpt-review', now);
    expect(await removeReview(zehra, 'review-1', 'Why', now)).toEqual({
      ok: false,
      reason: 'owned',
    });
    expect(await removeReview(elif, 'review-1', 'Layla told us', now)).toEqual({
      ok: false,
      reason: 'namesReporter',
    });
  });

  it('staff do not see one that waits for the other side', async () => {
    const waiting = sampleReviews.find((r) => r.id === 'review-5')!;
    setReviewStore(memoryReviewStore([{ ...waiting }]));
    const view = await getStaffReview(elif, 'review-5', now);
    const [mine] = await getWrittenReviews('member-sara', now);
    expect(view === null).toBe(!mine.published);
    expect((await getReviewsBy(elif, 'member-sara', now)).length).toBe(mine.published ? 1 : 0);
  });
});

describe('appealing a removed review', () => {
  const member = async (id: string) => (await memberStore().get(id))!;
  const appealed = async (by: StaffMember) => {
    await removeReview(by, 'review-1', 'It names a home address.', now);
    const aisha = await member('member-aisha');
    expect(await appealDecision(aisha, 'review', 'review-1', 'It names a street.', now)).toEqual({
      ok: true,
    });
    return (await getDecisionAppeal(aisha.id, 'review', 'review-1'))!;
  };
  const shown = async () =>
    (await getReviewsAbout('member-maryam', now)).some((v) => v.review.id === 'review-1');

  it('only its writer, only once it is removed, once, and with words', async () => {
    const aisha = await member('member-aisha');
    const send = (who: typeof aisha, text = 'Why') =>
      appealDecision(who, 'review', 'review-1', text, now);
    expect(await send(aisha)).toEqual({ ok: false, reason: 'notNeeded' });
    await removeReview(elif, 'review-1', 'Why', now);
    expect(await send(await member('member-maryam'))).toEqual({ ok: false, reason: 'notNeeded' });
    expect(await send(aisha, ' ')).toEqual({ ok: false, reason: 'empty' });
    expect(await send(aisha)).toEqual({ ok: true });
    expect(await send(aisha)).toEqual({ ok: false, reason: 'already' });
  });

  it('someone else decides it, and nobody restores it another way', async () => {
    const appeal = await appealed(elif);
    expect(await decideAppeal(elif, appeal.id, 'lift', now)).toEqual({
      ok: false,
      reason: 'sameStaff',
    });
    for (const by of [elif, zehra, admin]) {
      expect(await restoreReview(by, 'review-1', 'Fine', now)).toEqual({
        ok: false,
        reason: 'appealed',
      });
    }
    expect(await decideAppeal(zehra, appeal.id, 'warning', now)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    const view = (await getAppeals(zehra, now)).find((v) => v.appeal.id === appeal.id)!;
    expect(view).toMatchObject({
      original: { by: elif.id, reason: 'It names a home address.' },
      subject: { title: 'Review by Aisha about Maryam', href: '/admin/reviews/review-1' },
      blocked: undefined,
    });
    const todo = async (by: StaffMember) =>
      (await getWork(by, now)).tabs.todo.some((i) => i.id === appeal.id);
    expect(await todo(zehra)).toBe(true);
    expect(await todo(elif)).toBe(false);
  });

  it('upheld: the review and its rating are back, and she is told', async () => {
    const before = (await getRatings(now)).about('member-maryam', 'host').count;
    const appeal = await appealed(elif);
    expect(await decideAppeal(zehra, appeal.id, 'lift', now)).toEqual({ ok: true });
    expect(await shown()).toBe(true);
    expect((await getRatings(now)).about('member-maryam', 'host').count).toBe(before);
    expect((await getStaffReview(elif, 'review-1', now))?.removal).toBeUndefined();
    const notices = await getNotices('member-aisha');
    expect(notices.find((n) => n.kind === 'appealUpheld')).toMatchObject({
      title: 'Maryam',
      subject: { kind: 'review', id: 'review-1' },
    });
    // Removed again is a new decision, which she can appeal again.
    await removeReview(zehra, 'review-1', 'Something else', now);
    expect(await getDecisionAppeal('member-aisha', 'review', 'review-1')).toBeNull();
  });

  it('kept: it stays hidden for good, and she is told without a staff name', async () => {
    const appeal = await appealed(elif);
    expect(await decideAppeal(zehra, appeal.id, 'keep', now)).toEqual({ ok: true });
    expect(await shown()).toBe(false);
    expect((await restoreReview(admin, 'review-1', 'Fine', now)).ok).toBe(false);
    const notices = await getNotices('member-aisha');
    expect(notices.some((n) => n.kind === 'appealKept')).toBe(true);
    const copy = await exportData(await member('member-aisha'), now);
    expect(copy.appeals).toHaveLength(1);
    const words = JSON.stringify([notices, copy.appeals, copy.reviewsWritten]);
    for (const by of [elif, zehra]) expect(words).not.toContain(by.id);
  });

  it('only an admin answers for a review an admin removed', async () => {
    const appeal = await appealed(admin);
    expect(await decideAppeal(zehra, appeal.id, 'lift', now)).toEqual({
      ok: false,
      reason: 'adminTakedown',
    });
    expect(await decideAppeal(admin, appeal.id, 'lift', now)).toEqual({
      ok: false,
      reason: 'sameStaff',
    });
    const other = staff('staff-mariam', 'supervisor');
    expect(await decideAppeal(other, appeal.id, 'lift', now)).toEqual({ ok: true });
  });
});

describe('shifts', () => {
  const day = new Date(now.getTime() + 3 * 86_400_000).toISOString().slice(0, 10);
  const input = { day, from: '09:00', to: '17:00', repeat: 'once' as const };

  it('an admin plans and removes them; they never overlap', async () => {
    expect(await addShifts(admin, zehra.id, input, now)).toEqual({ ok: true });
    const again = await addShifts(admin, zehra.id, { ...input, from: '16:00', to: '20:00' }, now);
    expect(again).toEqual({ ok: false, reason: 'overlap' });
    // One of the seven days overlaps: none is added.
    const before = (await adminStore().shifts(now)).length;
    const week = await addShifts(admin, zehra.id, { ...input, repeat: 'week' }, now);
    expect(week).toEqual({ ok: false, reason: 'overlap' });
    expect(await adminStore().shifts(now)).toHaveLength(before);
    const person = (await getTeam(admin, now))!.find((p) => p.staff.id === zehra.id)!;
    expect(person.shifts).toHaveLength(2);
    expect(await removeShift(admin, person.shifts[1].id, now)).toEqual({ ok: true });
    expect(await adminStore().shifts(now)).toHaveLength(before - 1);
    const logged = (await adminStore().auditLog()).slice(-2).map((e) => e.action);
    expect(logged).toEqual(['shiftAdded', 'shiftRemoved']);
  });

  it('say who is on duty, not a fixed time', async () => {
    expect((await getDuty(elif.id, now)).until).toBeDefined();
    expect(await getDuty(admin.id, now)).toEqual({});
    const team = await getTeam(admin, now);
    expect(team?.at(-1)?.staff.id).toBe(admin.id);
  });
});
