import { beforeEach, describe, expect, it } from 'vitest';
import { events } from '@/server/db/sample/events';
import { members } from '@/server/db/sample/members';
import { plans } from '@/server/db/sample/plans';
import { reports } from '@/server/db/sample/reports';
import { decideAppeal } from '@/server/services/admin/appeals';
import { getBookings } from '@/server/services/admin/bookings';
import {
  getPost,
  getPosts,
  keepPost,
  makePlanPrivate,
  restorePost,
  takeDownPost,
} from '@/server/services/admin/posts';
import { getUserCities, getUsers } from '@/server/services/admin/users';
import { createEvent, getEvent, getEvents, rsvp } from '@/server/services/events';
import { getPlan, getPlans, postPlan } from '@/server/services/plans';
import { appealDecision, getDecisionAppeal } from '@/server/services/reports';
import { adminStore } from '@/server/store/admin';
import { addDays, isoDay } from '@/lib/stay-rules';
import type { StaffMember } from '@/types/admin';
import type { Report } from '@/types/report';

const now = new Date();
const today = isoDay(now);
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
const layla = member('member-layla');
const aisha = member('member-aisha');
const noor = member('member-noor');

const lastAudit = async () => (await adminStore().auditLog()).at(-1);

function report(id: string, target: Report['target']): Report {
  return {
    id,
    reference: `RPT-${id}`,
    reporterId: aisha.id,
    target,
    subjectId: layla.id,
    category: 'rules',
    details: 'Not what it says.',
    urgent: false,
    status: 'open',
    createdAt: now.toISOString(),
  };
}

let n = 0;
async function liveEvent(): Promise<string> {
  const made = await createEvent(
    layla,
    {
      title: `Circle ${++n}`,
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
    },
    now,
  );
  if (!made.ok) throw new Error('could not create');
  events.find((e) => e.id === made.id)!.state = 'live';
  return made.id;
}

async function livePlan(): Promise<string> {
  const made = await postPlan(
    layla,
    {
      route: ['Istanbul', `Rize ${++n}`],
      startDate: addDays(today, 8),
      endDate: addDays(today, 10),
      purpose: 'tourism',
      transport: 'bus',
      companions: true,
      meetups: true,
      description: 'Tea fields.',
      visibility: 'all',
      places: 3,
    },
    now,
  );
  if (!made.ok) throw new Error('could not post');
  plans.find((p) => p.id === made.id)!.state = 'live';
  return made.id;
}

const tabHas = async (tab: 'waiting' | 'live' | 'refused', id: string) =>
  (await getPosts(tab, now)).some((p) => p.id === id);

describe('taking an event down', () => {
  let id = '';
  beforeEach(async () => {
    id = await liveEvent();
  });

  it('needs a reason, hides it, tells her why, and closes its reports', async () => {
    reports.push(report(`e-${id}`, { kind: 'event', eventId: id }));
    await rsvp(aisha, id, now);
    expect((await getPosts('live', now))[0].reports.length).toBeGreaterThan(0);

    expect(await takeDownPost(moderator, 'event', id, '  ', now)).toMatchObject({
      reason: 'invalid',
    });
    expect(await takeDownPost(moderator, 'event', id, 'The venue is mixed.', now)).toEqual({
      ok: true,
    });
    expect((await getEvents(noor.id, {}, now)).some((v) => v.event.id === id)).toBe(false);
    const hers = await getEvent(layla.id, id, now);
    expect(hers).toMatchObject({ takenDown: true });
    expect(hers?.event.rejectionReason).toBe('The venue is mixed.');
    // A woman who was going learns it is off, not why.
    const going = await getEvent(aisha.id, id, now);
    expect(going?.event).toMatchObject({ state: 'rejected' });
    expect(going?.event.rejectionReason).toBeUndefined();
    expect(going?.takenDown).toBe(false);

    expect(reports.find((r) => r.id === `e-${id}`)?.status).toBe('resolved');
    expect(await tabHas('live', id)).toBe(false);
    expect((await getPosts('refused', now)).find((p) => p.id === id)).toMatchObject({
      status: 'takenDown',
      decision: { by: moderator.id, reason: 'The venue is mixed.' },
    });
    expect(
      (await adminStore().auditLog()).some(
        (e) => e.action === 'eventTakenDown' && e.reason === 'The venue is mixed.',
      ),
    ).toBe(true);
    expect(await takeDownPost(moderator, 'event', id, 'Again', now)).toMatchObject({
      reason: 'notFound',
    });
  });

  it('is undone with a reason, which only the log keeps', async () => {
    await takeDownPost(moderator, 'event', id, 'A mistake', now);
    expect(await restorePost(moderator, 'event', id, '', now)).toMatchObject({ reason: 'invalid' });
    expect(await restorePost(moderator, 'event', id, 'I misread it', now)).toEqual({ ok: true });
    expect(await tabHas('live', id)).toBe(true);
    expect((await getEvent(layla.id, id, now))?.event.rejectionReason).toBeUndefined();
    expect(await lastAudit()).toMatchObject({ action: 'eventRestored', reason: 'I misread it' });
    expect(await restorePost(moderator, 'event', id, 'Again', now)).toMatchObject({
      reason: 'notFound',
    });
  });

  it('once she appeals, someone else decides', async () => {
    await takeDownPost(moderator, 'event', id, 'The venue is mixed.', now);
    expect(await appealDecision(layla, 'event', id, 'It is not.', now)).toEqual({ ok: true });
    expect(await restorePost(moderator, 'event', id, 'Fine', now)).toMatchObject({
      reason: 'appealed',
    });
    const appeal = (await getDecisionAppeal(layla.id, 'event', id))!;
    expect(await decideAppeal(moderator, appeal.id, 'lift', now)).toMatchObject({
      reason: 'sameStaff',
    });
    expect(await decideAppeal(admin, appeal.id, 'lift', now)).toEqual({ ok: true });
    expect(await tabHas('live', id)).toBe(true);
    expect((await adminStore().takenDown('event')).has(id)).toBe(false);
  });

  it("a moderator does not answer an appeal against an admin's takedown", async () => {
    await takeDownPost(admin, 'event', id, 'The venue is mixed.', now);
    await appealDecision(layla, 'event', id, 'It is not.', now);
    const appeal = (await getDecisionAppeal(layla.id, 'event', id))!;
    expect(await decideAppeal(moderator, appeal.id, 'lift', now)).toMatchObject({
      reason: 'adminTakedown',
    });
  });

  it('works only on what is live', async () => {
    const event = events.find((e) => e.id === id)!;
    for (const state of ['underReview', 'rejected', 'cancelled', 'finished'] as const) {
      event.state = state;
      expect(await takeDownPost(moderator, 'event', id, 'Why', now)).toMatchObject({
        reason: 'notFound',
      });
    }
  });
});

describe('a trip', () => {
  it('is taken down and restored; its owner sees why', async () => {
    const id = await livePlan();
    expect((await takeDownPost(moderator, 'plan', id, 'Sells tickets.', now)).ok).toBe(true);
    expect((await getPlans(aisha.id, {}, now)).some((v) => v.plan.id === id)).toBe(false);
    const hers = await getPlan(layla.id, id, now);
    expect(hers).toMatchObject({ takenDown: true });
    expect(hers?.plan.rejectionReason).toBe('Sells tickets.');
    expect((await restorePost(moderator, 'plan', id, 'It does not', now)).ok).toBe(true);
    expect((await getPlans(aisha.id, {}, now)).some((v) => v.plan.id === id)).toBe(true);
  });

  it('taken down before reasons were asked is still listed, and can be restored', async () => {
    const id = await livePlan();
    plans.find((p) => p.id === id)!.cancelled = true;
    await adminStore().takeDown('plan', id, {
      by: moderator.id,
      at: now.toISOString(),
      reason: '',
    });
    expect(await getPost(moderator, 'plan', id, now)).toMatchObject({ status: 'takenDown' });
    expect((await restorePost(moderator, 'plan', id, 'Fine', now)).ok).toBe(true);
    expect((await getPost(moderator, 'plan', id, now))?.status).toBe('live');
  });

  it('its owner cancelled is not restored by staff', async () => {
    const id = await livePlan();
    plans.find((p) => p.id === id)!.cancelled = true;
    expect(await restorePost(moderator, 'plan', id, 'Fine', now)).toMatchObject({ ok: false });
  });

  it('is kept when no rule was broken, or shown only by link', async () => {
    const id = await livePlan();
    expect(await keepPost(moderator, 'plan', id, now)).toMatchObject({ reason: 'noReports' });
    reports.push(report(`p-${id}`, { kind: 'plan', planId: id }));
    expect((await keepPost(moderator, 'plan', id, now)).ok).toBe(true);
    expect(reports.find((r) => r.id === `p-${id}`)?.status).toBe('dismissed');
    expect(await tabHas('live', id)).toBe(true);
    expect((await makePlanPrivate(moderator, id, now)).ok).toBe(true);
    expect((await getPost(moderator, 'plan', id, now))?.status).toBe('live');
    expect((await getPlans(aisha.id, {}, now)).some((v) => v.plan.id === id)).toBe(false);
  });
});

describe('the filters', () => {
  it('users: each one keeps only the rows that show it', async () => {
    const all = await getUsers({}, now);
    const cities = await getUserCities();
    expect(new Set(all.map((r) => r.member.city).filter(Boolean))).toEqual(new Set(cities));
    const city = await getUsers({ city: cities[0] }, now);
    expect(city.length).toBeGreaterThan(0);
    expect(city.every((r) => r.member.city === cities[0])).toBe(true);
    const since = addDays(today, -90);
    const joined = await getUsers({ joinedDays: 90 }, now);
    expect(joined.map((r) => r.member.id).sort()).toEqual(
      all
        .filter((r) => r.member.memberSince >= since)
        .map((r) => r.member.id)
        .sort(),
    );
  });

  it('bookings: by dates, city and status, alone and together', async () => {
    const { rows, cities } = await getBookings({});
    const first = rows[0].stay;
    const on = (await getBookings({ from: first.checkIn, to: first.checkIn })).rows;
    expect(on.map((r) => r.stay.id)).toContain(first.id);
    expect(
      on.every((r) => r.stay.checkIn <= first.checkIn && r.stay.checkOut >= first.checkIn),
    ).toBe(true);
    for (const city of cities) {
      const found = (await getBookings({ city })).rows;
      expect(found.length).toBeGreaterThan(0);
      expect(found.every((r) => r.listing.city === city)).toBe(true);
    }
    const disputes = (await getBookings({ status: 'dispute' })).rows;
    expect(disputes.length).toBeGreaterThan(0);
    expect(disputes.every((r) => r.dispute?.status === 'open')).toBe(true);
    const cancelled = (await getBookings({ status: 'cancelled' })).rows;
    expect(cancelled.every((r) => r.stay.status.startsWith('cancelledBy'))).toBe(true);
    const confirmed = (await getBookings({ status: 'confirmed' })).rows;
    expect(confirmed.every((r) => r.stay.status === 'confirmed')).toBe(true);
    expect((await getBookings({ status: 'dispute', to: '2001-01-01' })).rows).toEqual([]);
  });
});
