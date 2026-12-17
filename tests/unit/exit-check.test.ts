import { describe, expect, it } from 'vitest';
import { addDays, isoDay } from '@/lib/stay-rules';
import { events, rsvps } from '@/server/mock/events';
import { hostListings, removedListings } from '@/server/mock/hosting';
import { members, SIGNED_IN_MEMBER_ID } from '@/server/mock/members';
import { stays } from '@/server/mock/stays';
import { decideAppeal } from '@/server/services/admin/appeals';
import { decideListing } from '@/server/services/admin/listings';
import { closeCase } from '@/server/services/admin/reports';
import { confirmStillComing, editEvent, getEventToEdit } from '@/server/services/events';
import { acceptRequest, countHostCancellations, removeListing } from '@/server/services/hosting';
import { getSearchableListings, isRemoved } from '@/server/services/listings';
import { editPlan, getPlanToEdit, postPlan } from '@/server/services/plans';
import { appealDecision, fileReport, getDecisionAppeal } from '@/server/services/reports';
import { markTermsAgreed } from '@/server/services/stays';
import type { StaffMember } from '@/types/admin';
import type { Member } from '@/types/member';
import type { PlanInput } from '@/types/plan';

/** The gaps the Phase 1 exit check found against the design's flow boards. */

const now = new Date();
const today = isoDay(now);
const member = (id: string) => members.find((m) => m.id === id) as Member;
const supervisor: StaffMember = {
  id: 'staff-admin',
  name: 'Nadia',
  role: 'supervisor',
} as StaffMember;
const moderator: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif',
  role: 'moderator',
} as StaffMember;

describe('removing a listing (host flow: pause or remove)', () => {
  it('is refused while a stay or request on it is still to come', async () => {
    const result = await removeListing('member-maryam', 'hl-room-near-university', now);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('staysBooked');
      expect(result.count).toBeGreaterThan(0);
    }
  });

  it('removes a draft, and a removed listing leaves search', async () => {
    expect(await removeListing('member-maryam', 'hl-second-room', now)).toEqual({
      ok: true,
      listingId: undefined,
    });
    expect(hostListings.some((l) => l.id === 'hl-second-room')).toBe(false);
    removedListings.add('bright-room-by-the-sea');
    expect(await isRemoved('bright-room-by-the-sea')).toBe(true);
    expect((await getSearchableListings()).map((l) => l.id)).not.toContain(
      'bright-room-by-the-sea',
    );
    removedListings.delete('bright-room-by-the-sea');
  });

  it('only lets the host remove her own listing', async () => {
    expect(await removeListing('member-zeynep', 'hl-room-near-university', now)).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });
});

describe('host cancellations on her profile', () => {
  const at = new Date('2026-12-17T12:00:00Z');

  it('counts confirmed stays she cancelled as host in the last year', async () => {
    expect(await countHostCancellations('member-maryam', at)).toBe(1);
    expect(await countHostCancellations('member-maryam', new Date('2028-01-01'))).toBe(0);
  });

  it('never counts a cancellation for a safety reason', async () => {
    const stay = stays.find((s) => s.id === 'stay-0951')!;
    stay.hostCancelReason = 'safety';
    expect(await countHostCancellations('member-maryam', at)).toBe(0);
    stay.hostCancelReason = undefined;
  });
});

describe('a host reports a guest whose request waits', () => {
  it('holds the request until the report closes', async () => {
    const maryam = member('member-maryam');
    const stay = stays.find((s) => s.id === 'stay-1080')!;
    const filed = await fileReport(
      maryam,
      { kind: 'member', memberId: 'member-fatima' },
      'rules',
      'Her profile does not match.',
      now,
    );
    expect(filed.ok).toBe(true);
    expect(stay.heldForReport).toBeDefined();
    expect(stay.expiresAt).toBeUndefined();
    expect(await acceptRequest('member-maryam', 'stay-1080', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });

    const reportId = stay.heldForReport!.reportId;
    expect((await closeCase(supervisor, reportId, 'noRuleBroken', now)).ok).toBe(true);
    expect(stay.heldForReport).toBeUndefined();
    expect(Date.parse(stay.expiresAt!)).toBeGreaterThan(now.getTime());
  });

  it('refuses more than four screenshots', async () => {
    expect(
      await fileReport(member(SIGNED_IN_MEMBER_ID), { kind: 'general' }, 'other', '', now, [
        'a.png',
        'b.png',
        'c.png',
        'd.png',
        'e.png',
      ]),
    ).toEqual({ ok: false, reason: 'tooManyPictures' });
  });
});

describe('editing a plan', () => {
  const input: PlanInput = {
    route: ['Istanbul', 'Bursa'],
    startDate: addDays(today, 10),
    endDate: addDays(today, 12),
    purpose: 'tourism',
    transport: 'bus',
    companions: true,
    meetups: true,
    description: 'A weekend in Bursa.',
    visibility: 'all',
    places: 3,
  };

  it('lets the poster change it, and nobody else', async () => {
    const layla = member(SIGNED_IN_MEMBER_ID);
    const posted = await postPlan(layla, input, now);
    if (!posted.ok) throw new Error('could not post');
    const changed = { ...input, endDate: addDays(today, 13) };
    expect(await editPlan('member-zeynep', posted.id, changed, now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(await editPlan(layla.id, posted.id, changed, now)).toEqual({ ok: true });
    expect((await getPlanToEdit(layla.id, posted.id, now))?.endDate).toBe(addDays(today, 13));
  });

  it('checks the form again', async () => {
    const layla = member(SIGNED_IN_MEMBER_ID);
    const posted = await postPlan(layla, input, now);
    if (!posted.ok) throw new Error('could not post');
    const result = await editPlan(layla.id, posted.id, { ...input, places: 0 }, now);
    expect(result.ok).toBe(false);
  });
});

describe('editing an event', () => {
  it('asks every woman going whether she still comes when the time moves', async () => {
    const input = await getEventToEdit('member-hatice', 'food-walk');
    expect(input).not.toBeNull();
    expect(await getEventToEdit(SIGNED_IN_MEMBER_ID, 'food-walk')).toBeNull();
    expect(
      await editEvent('member-hatice', 'food-walk', { ...input!, startTime: '12:00' }, now),
    ).toEqual({ ok: true });
    expect(events.find((e) => e.id === 'food-walk')?.startTime).toBe('12:00');
    const laylas = rsvps.find(
      (r) => r.eventId === 'food-walk' && r.memberId === SIGNED_IN_MEMBER_ID,
    )!;
    expect(laylas.askStillComing).toBe(true);
    expect((await confirmStillComing(SIGNED_IN_MEMBER_ID, 'food-walk')).ok).toBe(true);
    expect(laylas.askStillComing).toBe(false);
  });

  it('keeps at least as many places as women going', async () => {
    const input = await getEventToEdit('member-hatice', 'food-walk');
    const result = await editEvent('member-hatice', 'food-walk', { ...input!, capacity: 1 }, now);
    expect(result).toEqual({ ok: false, reason: 'invalid', errors: { capacity: 'belowGoing' } });
  });
});

describe('appealing a rejected listing', () => {
  it('goes to a different moderator, and upheld puts it live', async () => {
    const zeynep = member('member-zeynep');
    expect(
      (
        await decideListing(
          moderator,
          'hl-zeynep-balcony',
          { kind: 'reject', reason: 'Shared' },
          now,
        )
      ).ok,
    ).toBe(true);
    expect(
      (await appealDecision(zeynep, 'listing', 'hl-zeynep-balcony', 'It is women only.', now)).ok,
    ).toBe(true);
    expect(await appealDecision(zeynep, 'listing', 'hl-zeynep-balcony', 'Again', now)).toEqual({
      ok: false,
      reason: 'already',
    });
    const appeal = await getDecisionAppeal(zeynep.id, 'listing', 'hl-zeynep-balcony');
    expect(await decideAppeal(moderator, appeal!.id, 'lift', now)).toEqual({
      ok: false,
      reason: 'sameStaff',
    });
    expect(await decideAppeal(supervisor, appeal!.id, 'warning', now)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await decideAppeal(supervisor, appeal!.id, 'lift', now)).toEqual({ ok: true });
    expect(hostListings.find((l) => l.id === 'hl-zeynep-balcony')?.state).toBe('live');
  });

  it('only the woman who made it can appeal, and only once it is rejected', async () => {
    expect(
      await appealDecision(member('member-hatice'), 'listing', 'hl-hatice-roof', 'Please', now),
    ).toEqual({ ok: false, reason: 'notNeeded' });
    expect(
      await appealDecision(member(SIGNED_IN_MEMBER_ID), 'listing', 'hl-zeynep-balcony', 'x', now),
    ).toEqual({ ok: false, reason: 'notNeeded' });
  });
});

describe('payment terms agreed in a paid stay chat', () => {
  it('records each side once, on a confirmed paid stay only', async () => {
    const stay = stays.find((s) => s.id === 'stay-1042')!;
    expect(await markTermsAgreed(SIGNED_IN_MEMBER_ID, 'stay-1042', now)).toEqual({ ok: true });
    expect(stay.termsAgreed?.guest).toBeDefined();
    expect(stay.termsAgreed?.host).toBeUndefined();
    expect(await markTermsAgreed('member-maryam', 'stay-1042', now)).toEqual({ ok: true });
    expect(stay.termsAgreed?.host).toBeDefined();
    expect(await markTermsAgreed('member-zeynep', 'stay-1042', now)).toEqual({
      ok: false,
      reason: 'notFound',
    });
    // Completed, and on a free room.
    expect(await markTermsAgreed(SIGNED_IN_MEMBER_ID, 'stay-1001', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
  });
});
