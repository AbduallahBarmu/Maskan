import { beforeEach, describe, expect, it } from 'vitest';
import { eventReviewText, planReviewText } from '@/lib/post-review';
import { addDays, isoDay } from '@/lib/stay-rules';
import { members, SIGNED_IN_MEMBER_ID } from '@/server/db/sample/members';
import { getAccountSummary } from '@/server/services/account';
import { decideAppeal } from '@/server/services/admin/appeals';
import {
  decideEvent,
  getFlagged,
  getPlanInReview,
  reviewPlan,
} from '@/server/services/admin/content';
import { getQueueCounts } from '@/server/services/admin/core';
import {
  answerRsvp,
  createEvent,
  editEvent,
  getEvent,
  getEvents,
  getEventToEdit,
  rsvp,
} from '@/server/services/events';
import {
  answerJoin,
  askToJoin,
  editPlan,
  getPlan,
  getPlans,
  getPlanToEdit,
  postPlan,
} from '@/server/services/plans';
import { appealDecision, getDecisionAppeal } from '@/server/services/reports';
import { startShare } from '@/server/services/safety';
import type { StaffMember } from '@/types/admin';
import type { EventInput } from '@/types/event';
import type { Member } from '@/types/member';
import type { PlanInput } from '@/types/plan';

/** Every trip and event waits for a moderator; a major edit sends it back. */

const now = new Date();
const today = isoDay(now);
const m = (id: string) => members.find((x) => x.id === id) as Member;
const layla = m(SIGNED_IN_MEMBER_ID);
const aisha = m('member-aisha');
const noor = m('member-noor');
const staff = (id: string, role: StaffMember['role']): StaffMember => ({
  id,
  name: id,
  role,
  dutyUntil: '22:00',
});
const moderator = staff('staff-moderator', 'moderator');
const supervisor = staff('staff-admin', 'supervisor');

const planInput: PlanInput = {
  route: ['Istanbul', 'Rize'],
  startDate: addDays(today, 10),
  endDate: addDays(today, 12),
  purpose: 'tourism',
  transport: 'bus',
  companions: true,
  meetups: true,
  description: 'Tea fields.',
  visibility: 'all',
  places: 3,
};
const eventInput: EventInput = {
  title: 'Book circle',
  date: addDays(today, 6),
  startTime: '18:00',
  area: 'Fatih',
  meetingPoint: 'Room 2',
  capacity: 5,
  price: null,
  approval: false,
  description: 'Bring a book.',
  category: 'study',
  languages: ['Arabic'],
  venueConfirmed: true,
};

describe('a travel plan', () => {
  let id = '';
  const inFeed = async () => (await getPlans(aisha.id, {}, now)).some((v) => v.plan.id === id);
  const approve = () => reviewPlan(moderator, id, true, '', now);

  beforeEach(async () => {
    const posted = await postPlan(layla, planInput, now);
    if (!posted.ok) throw new Error('could not post');
    id = posted.id;
  });

  it('is only for its poster until a moderator approves it', async () => {
    expect((await getPlan(layla.id, id, now))?.plan.state).toBe('underReview');
    expect(await getPlan(aisha.id, id, now)).toBeNull();
    expect(await getPlan('', id, now)).toBeNull();
    expect(await inFeed()).toBe(false);
    expect(await askToJoin(aisha, id, 'Salam', now)).toEqual({ ok: false, reason: 'notFound' });
    expect(await startShare(layla.id, 'plan', id, now)).toEqual({ ok: false, reason: 'notFound' });
    expect((await getFlagged('plan', 'moderator')).find((i) => i.id === id)).toMatchObject({
      why: ['newPost'],
      href: `/admin/content/plan/${id}`,
    });

    const waiting = (await getQueueCounts()).plans;
    expect(await approve()).toEqual({ ok: true });
    expect((await getQueueCounts()).plans).toBe(waiting - 1);
    expect(await inFeed()).toBe(true);
    expect(await askToJoin(aisha, id, 'Salam', now)).toEqual({ ok: true });
  });

  it('waits even when only her link opens it', async () => {
    const posted = await postPlan(layla, { ...planInput, visibility: 'link' }, now);
    if (!posted.ok) throw new Error('could not post');
    expect(await getPlan(aisha.id, posted.id, now)).toBeNull();
  });

  it('is refused with a reason she reads, and she can appeal once', async () => {
    expect(await reviewPlan(moderator, id, false, ' ', now)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await reviewPlan(moderator, id, false, 'Not a real trip.', now)).toEqual({ ok: true });
    expect(await getPlan(aisha.id, id, now)).toBeNull();
    expect(await getPlanToEdit(layla.id, id, now)).toBeNull();
    const mine = (await getAccountSummary(layla, 'traveler', now)).plans.find(
      (v) => v.plan.id === id,
    );
    expect(mine?.plan.rejectionReason).toBe('Not a real trip.');

    expect(await appealDecision(aisha, 'plan', id, 'Please', now)).toMatchObject({ ok: false });
    expect(await appealDecision(layla, 'plan', id, 'It is real.', now)).toEqual({ ok: true });
    expect(await appealDecision(layla, 'plan', id, 'Again', now)).toEqual({
      ok: false,
      reason: 'already',
    });
    const appeal = (await getDecisionAppeal(layla.id, 'plan', id))!;
    expect(await decideAppeal(moderator, appeal.id, 'lift', now)).toMatchObject({
      reason: 'sameStaff',
    });
    expect(await decideAppeal(supervisor, appeal.id, 'lift', now)).toEqual({ ok: true });
    expect(await inFeed()).toBe(true);
  });

  it('goes back to review on a new route or description, not on new dates', async () => {
    await approve();
    await askToJoin(aisha, id, 'Salam', now);
    await answerJoin(layla.id, id, aisha.id, 'accept', now);
    await askToJoin(noor, id, 'Salam', now);

    await editPlan(layla.id, id, { ...planInput, endDate: addDays(today, 13), places: 4 }, now);
    expect((await getPlan(layla.id, id, now))?.plan.state).toBe('live');

    await editPlan(layla.id, id, { ...planInput, description: 'Something else.' }, now);
    expect(await inFeed()).toBe(false);
    expect(await getPlan('member-sara', id, now)).toBeNull();
    // Aisha is in it, so she still sees it and keeps the chat; Noor cannot be let in yet.
    expect((await getPlan(aisha.id, id, now))?.threadId).toBeDefined();
    expect(await answerJoin(layla.id, id, noor.id, 'accept', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    await approve();
    expect((await answerJoin(layla.id, id, noor.id, 'accept', now)).ok).toBe(true);
  });

  it('cannot be approved after she changed what the moderator read', async () => {
    const seen = planReviewText((await getPlanInReview(id))!);
    await editPlan(layla.id, id, { ...planInput, description: 'Changed meanwhile.' }, now);
    expect(await reviewPlan(moderator, id, true, '', now, seen)).toEqual({
      ok: false,
      reason: 'changed',
    });
    expect((await getPlan(layla.id, id, now))?.plan.state).toBe('underReview');
  });
});

describe('an event', () => {
  let id = '';
  const listed = async () => (await getEvents(noor.id, {}, now)).some((v) => v.event.id === id);
  const edit = async (over: Partial<EventInput>) =>
    editEvent(layla.id, id, { ...(await getEventToEdit(layla.id, id))!, ...over }, now);

  beforeEach(async () => {
    const created = await createEvent(layla, eventInput, now);
    if (!created.ok) throw new Error('could not create');
    id = created.id;
  });

  it('stays live on a new time or price, and goes back on a new meeting point', async () => {
    expect(await listed()).toBe(false);
    expect((await rsvp(aisha, id, now)).ok).toBe(false);
    await decideEvent(moderator, id, true, '', now);
    expect(await rsvp(aisha, id, now)).toEqual({ ok: true, status: 'going' });

    expect(await edit({ startTime: '19:00', price: 50 })).toEqual({ ok: true });
    expect(await listed()).toBe(true);

    expect(await edit({ meetingPoint: 'Somewhere else' })).toEqual({ ok: true });
    expect(await listed()).toBe(false);
    expect(await getEvent(noor.id, id, now)).toBeNull();
    expect((await rsvp(noor, id, now)).ok).toBe(false);
    const hers = await getEvent(aisha.id, id, now);
    expect(hers?.meetingPoint).toBe('Somewhere else');
    expect(hers?.threadId).toBeDefined();
    expect(hers?.mine?.askStillComing).toBe(true);

    // Refused: she learns it is not going ahead, not why.
    await decideEvent(moderator, id, false, 'The venue is mixed.', now);
    const refused = await getEvent(aisha.id, id, now);
    expect(refused?.event.state).toBe('rejected');
    expect(refused?.event.rejectionReason).toBeUndefined();
    expect((await getEvent(layla.id, id, now))?.event.rejectionReason).toMatch(/mixed/);
  });

  it('lets nobody new in while it is checked again', async () => {
    await edit({ approval: true });
    await decideEvent(moderator, id, true, '', now);
    expect(await rsvp(aisha, id, now)).toEqual({ ok: true, status: 'requested' });
    await edit({ title: 'Another title' });
    expect((await answerRsvp(layla.id, id, aisha.id, 'accept', now)).ok).toBe(false);
    expect((await answerRsvp(layla.id, id, aisha.id, 'decline', now)).ok).toBe(true);
  });

  it('cannot be approved after she changed what the moderator read', async () => {
    const seen = eventReviewText(eventInput);
    await edit({ description: 'Changed meanwhile.' });
    expect(await decideEvent(moderator, id, true, '', now, seen)).toMatchObject({
      reason: 'changed',
    });
  });
});
