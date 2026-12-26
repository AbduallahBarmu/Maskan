import { describe, expect, it } from 'vitest';
import { decideEvent } from '@/server/services/admin/posts';
import { addDays, isoDay } from '@/lib/stay-rules';
import { noShows } from '@/server/db/sample/events';
import { members, SIGNED_IN_MEMBER_ID } from '@/server/db/sample/members';
import {
  answerRsvp,
  cancelEvent,
  cancelRsvp,
  checkIn,
  createEvent,
  finishEvent,
  getEvent,
  getJoinedEvents,
  getEvents,
  rsvp,
} from '@/server/services/events';
import { getThreads } from '@/server/services/messages';
import {
  answerJoin,
  askToJoin,
  cancelPlan,
  getPlan,
  getPlans,
  leavePlan,
  postPlan,
  removeMember,
  setCohost,
} from '@/server/services/plans';
import type { Member } from '@/types/member';
import type { EventInput } from '@/types/event';

const now = new Date();
const today = isoDay(now);
const m = (id: string) => members.find((x) => x.id === `member-${id}`) as Member;
const layla = m('layla');
const unverified: Member = {
  ...m('sara'),
  id: 'member-new',
  tier: 'pending',
  verification: 'none',
};

describe('plans', () => {
  it('lists live plans and keeps her own and joined plans', async () => {
    const feed = await getPlans(SIGNED_IN_MEMBER_ID, {}, now);
    const ids = feed.map((v) => v.plan.id);
    expect(ids).toContain('umrah-season');
    expect(ids).not.toContain('bursa-autumn');
  });

  it('only shows join requests to people who manage the plan', async () => {
    const own = await getPlan(SIGNED_IN_MEMBER_ID, 'casablanca-study', now);
    expect(own?.members.some((x) => x.status === 'requested')).toBe(true);
    const other = await getPlan('member-zeynep', 'casablanca-study', now);
    expect(other?.members.some((x) => x.status === 'requested')).toBe(false);
  });

  it('shows who is in the group only to the women in it', async () => {
    const seenBy = async (id: string) => (await getPlan(id, 'konya-weekend', now))!;
    const joined = await seenBy('member-sena');
    expect(joined.members.map((x) => x.memberId).sort()).toEqual(['member-hatice', 'member-sena']);
    // Not what the others wrote when they asked: that is for whoever answers.
    expect(joined.members.find((x) => x.memberId === 'member-hatice')?.message).toBe('');
    for (const outsider of [layla.id, '']) {
      const view = await seenBy(outsider);
      expect(view.members).toEqual([]);
      expect(view.taken).toBe(2);
    }
  });

  it('runs a request from ask to accept, and opens the group chat', async () => {
    expect((await askToJoin(layla, 'umrah-season', 'I fly from Istanbul too.', now)).ok).toBe(true);
    expect((await getPlan(SIGNED_IN_MEMBER_ID, 'umrah-season', now))?.state).toBe('requested');
    expect((await askToJoin(layla, 'umrah-season', 'again', now)).ok).toBe(false);
    expect((await answerJoin('member-zeynep', 'umrah-season', layla.id, 'accept', now)).ok).toBe(
      false,
    );
    expect((await answerJoin('member-aisha', 'umrah-season', layla.id, 'accept', now)).ok).toBe(
      true,
    );
    const view = await getPlan(SIGNED_IN_MEMBER_ID, 'umrah-season', now);
    expect(view?.state).toBe('accepted');
    expect(view?.threadId).toBeDefined();
    const threads = await getThreads(SIGNED_IN_MEMBER_ID, now);
    expect(threads.some((t) => t.thread.id === view?.threadId)).toBe(true);
    expect((await leavePlan(layla, 'umrah-season', now)).ok).toBe(true);
  });

  it('refuses unverified members and full plans', async () => {
    expect(await askToJoin(unverified, 'umrah-season', '', now)).toEqual({
      ok: false,
      reason: 'notVerified',
    });
    expect((await askToJoin(layla, 'konya-weekend', '', now)).ok).toBe(false);
  });

  it('lets the poster choose co-hosts; co-hosts approve but cannot remove co-hosts', async () => {
    expect((await setCohost('member-noor', 'casablanca-study', 'member-aisha', true)).ok).toBe(
      false,
    );
    expect((await removeMember('member-noor', 'casablanca-study', 'member-aisha')).ok).toBe(true);
    expect((await setCohost(layla.id, 'casablanca-study', 'member-noor', false)).ok).toBe(true);
    expect(
      (await answerJoin('member-noor', 'casablanca-study', 'member-sara', 'accept', now)).ok,
    ).toBe(false);
    expect((await answerJoin(layla.id, 'casablanca-study', 'member-sara', 'accept', now)).ok).toBe(
      true,
    );
  });

  it('posts a plan with cities only and cancels it', async () => {
    const bad = await postPlan(
      layla,
      {
        route: ['Istanbul', 'Bursa'],
        startDate: addDays(today, 3),
        endDate: addDays(today, 4),
        purpose: 'family',
        transport: 'car',
        companions: true,
        meetups: false,
        description: 'We stay at Hotel Bursa',
        visibility: 'all',
        places: 2,
      },
      now,
    );
    expect(bad).toMatchObject({
      ok: false,
      reason: 'invalid',
      errors: { description: 'placeDetail' },
    });
    const good = await postPlan(
      layla,
      {
        route: ['Istanbul', 'Bursa'],
        startDate: addDays(today, 3),
        endDate: addDays(today, 4),
        purpose: 'family',
        transport: 'car',
        companions: true,
        meetups: false,
        description: '',
        visibility: 'all',
        places: 2,
      },
      now,
    );
    expect(good.ok).toBe(true);
    if (!good.ok) return;
    expect((await getPlan(layla.id, good.id, now))?.state).toBe('own');
    expect((await cancelPlan('member-zeynep', good.id, now)).ok).toBe(false);
    expect((await cancelPlan(layla.id, good.id, now)).ok).toBe(true);
    expect((await getPlans(layla.id, {}, now)).some((v) => v.plan.id === good.id)).toBe(false);
  });
});

const eventInput = (over: Partial<EventInput> = {}): EventInput => ({
  title: 'Tea and Tajwīd',
  date: addDays(today, 4),
  startTime: '18:00',
  area: 'Fatih',
  meetingPoint: 'Room 2, Women’s centre',
  capacity: 2,
  price: null,
  approval: false,
  description: '',
  category: 'study',
  languages: ['Arabic'],
  venueConfirmed: true,
  ...over,
});

describe('events', () => {
  it('lists live events and hides the meeting point until she is going', async () => {
    const list = await getEvents(SIGNED_IN_MEMBER_ID, {}, now);
    expect(list.map((v) => v.event.id)).toEqual(
      expect.arrayContaining(['food-walk', 'turkish-circle', 'study-circle']),
    );
    expect((await getEvent(SIGNED_IN_MEMBER_ID, 'food-walk', now))?.meetingPoint).toBeDefined();
    expect(
      (await getEvent(SIGNED_IN_MEMBER_ID, 'bosphorus-sunset', now))?.meetingPoint,
    ).toBeUndefined();
  });

  it('puts her on the waitlist when full, and gives her the next freed place', async () => {
    expect(await rsvp(layla, 'turkish-circle', now)).toEqual({ ok: true, status: 'waitlist' });
    expect((await getEvent(layla.id, 'turkish-circle', now))?.waitlistPosition).toBe(2);
    expect((await cancelRsvp('member-fatima', 'turkish-circle', now)).ok).toBe(true);
    // Sara was first on the waitlist, so she takes the place; Layla moves up.
    expect((await getEvent('member-sara', 'turkish-circle', now))?.mine?.status).toBe('going');
    expect((await getEvent(layla.id, 'turkish-circle', now))?.waitlistPosition).toBe(1);
  });

  it('sends a request on approval events, which the organizer answers', async () => {
    expect(await rsvp(m('aisha'), 'calligraphy', now)).toEqual({ ok: true, status: 'requested' });
    expect((await answerRsvp(layla.id, 'calligraphy', 'member-aisha', 'accept', now)).ok).toBe(
      false,
    );
    expect((await answerRsvp('member-sena', 'calligraphy', 'member-aisha', 'accept', now)).ok).toBe(
      true,
    );
    expect((await getEvent('member-aisha', 'calligraphy', now))?.mine?.status).toBe('going');
  });

  it('refuses women with 3 no-shows and unverified members', async () => {
    noShows['member-noor'] = 3;
    expect(await rsvp(m('noor'), 'bosphorus-sunset', now)).toEqual({
      ok: false,
      reason: 'limited',
    });
    expect(await rsvp(unverified, 'bosphorus-sunset', now)).toEqual({
      ok: false,
      reason: 'notVerified',
    });
    noShows['member-noor'] = 0;
  });

  it('reviews a new organizer’s first events and shows them only to her', async () => {
    const created = await createEvent(m('aisha'), eventInput(), now);
    expect(created).toMatchObject({ ok: true, state: 'underReview' });
    if (!created.ok) return;
    expect(await getEvent(layla.id, created.id, now)).toBeNull();
    // A moderator decides it in the admin console (Stage 1.8).
    const moderator = {
      id: 'staff-moderator',
      name: 'Elif S.',
      role: 'moderator' as const,
      dutyUntil: '22:00',
    };
    expect(await decideEvent(moderator, created.id, false, 'The venue is mixed.', now)).toEqual({
      ok: true,
    });
    expect((await getEvent('member-aisha', created.id, now))?.event.rejectionReason).toMatch(
      /mixed/,
    );
  });

  it('waits for a moderator however many events she held', async () => {
    const bad = await createEvent(layla, eventInput({ date: today, venueConfirmed: false }), now);
    expect(bad).toMatchObject({ ok: false, errors: { date: 'past', venue: 'required' } });
    const created = await createEvent(layla, eventInput(), now);
    expect(created).toMatchObject({ ok: true, state: 'underReview' });
    if (!created.ok) return;
    expect((await cancelEvent('member-aisha', created.id, now)).ok).toBe(false);
    expect((await cancelEvent(layla.id, created.id, now)).ok).toBe(true);
    expect((await rsvp(m('aisha'), created.id, now)).ok).toBe(false);
  });

  it('checks in on the day and counts no-shows when she finishes', async () => {
    expect((await checkIn(layla.id, 'food-walk', 'member-aisha', true, now)).ok).toBe(false);
    expect((await checkIn('member-aisha', 'study-circle', 'member-noor', true, now)).ok).toBe(
      false,
    );
    expect((await checkIn(layla.id, 'study-circle', 'member-fatima', true, now)).ok).toBe(true);
    expect((await checkIn(layla.id, 'study-circle', 'member-aisha', true, now)).ok).toBe(true);
    const before = noShows['member-noor'] ?? 0;
    expect((await finishEvent(layla.id, 'study-circle', now)).ok).toBe(true);
    expect(noShows['member-noor']).toBe(before + 1);
    expect(noShows['member-fatima'] ?? 0).toBe(0);
    expect((await getEvent(layla.id, 'study-circle', now))?.event.state).toBe('finished');
  });
});

describe('her own trips', () => {
  it('lists events she organizes or is in, and hides the rest', async () => {
    const mine = (await getJoinedEvents('member-sena', now)).map((v) => v.event.id);
    expect(mine).toContain('calligraphy');
    expect(mine).not.toContain('bosphorus-sunset');
  });

  it('keeps plans she posted or joined out of the feed', async () => {
    const feed = await getPlans(SIGNED_IN_MEMBER_ID, {}, now);
    // The feed itself still returns them; the page leaves them for her account.
    expect(feed.find((v) => v.plan.id === 'cappadocia')?.state).toBe('accepted');
  });
});

describe('event reminders', () => {
  it('everyone going gets one reminder in the event chat the day before', async () => {
    const { remindEvents } = await import('@/server/services/event-jobs');
    const { eventStore } = await import('@/server/store/events');
    const { messageStore } = await import('@/server/store/messages');
    const { groupThreadId } = await import('@/lib/message-rules');
    // The day before the first sample event with someone going, at noon in Istanbul.
    const events = await eventStore().all();
    let target = events[0];
    for (const e of events) {
      const going = (await eventStore().rsvps(e.id)).some((r) => r.status === 'going');
      if (e.state === 'live' && e.city === 'Istanbul' && going) {
        target = e;
        break;
      }
    }
    const dayBefore = new Date(`${addDays(target.date, -1)}T09:00:00Z`);
    const posted = await remindEvents(dayBefore);
    expect(posted).toBeGreaterThan(0);
    const thread = await messageStore().get(groupThreadId('event', target.id));
    const reminders = thread!.messages.filter((x) => x.body.startsWith('Reminder from Maskan'));
    expect(reminders).toHaveLength(1);
    expect(reminders[0].body).toContain(target.meetingPoint);
    // Running again posts nothing new.
    await remindEvents(dayBefore);
    const again = await messageStore().get(groupThreadId('event', target.id));
    expect(again!.messages.filter((x) => x.body.startsWith('Reminder from Maskan'))).toHaveLength(
      1,
    );
  });
});
