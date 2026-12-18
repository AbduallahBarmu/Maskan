import { describe, expect, it } from 'vitest';
import { decideListing } from '@/server/services/admin/listings';
import { HOSTING_MEMBER_ID } from '@/server/db/sample/members';
import {
  acceptRequest,
  askGuest,
  cancelAsHost,
  createDraft,
  declineRequest,
  getCalendar,
  getDashboard,
  getHostListing,
  getHostStay,
  saveDraft,
  setPaused,
  submitForReview,
  toggleDay,
} from '@/server/services/hosting';
import { book, getStay } from '@/server/services/stays';
import { getSearchableListings } from '@/server/services/listings';
import { members } from '@/server/db/sample/members';
import { addDays, isoDay } from '@/lib/stay-rules';

const host = HOSTING_MEMBER_ID;
const layla = members.find((m) => m.id === 'member-layla')!;
const now = new Date();

async function request(checkIn: string, checkOut: string) {
  const result = await book(
    layla,
    {
      listingId: 'room-near-university',
      checkIn,
      checkOut,
      guests: 1,
      message: 'Salam',
      shareWithContacts: false,
      acceptRules: true,
    },
    now,
  );
  if (!result.ok) throw new Error('request failed');
  return result.stayId;
}

describe('dashboard', () => {
  it('lists requests to answer and arrivals this week', async () => {
    const dash = await getDashboard(host, now);
    expect(dash.needsAnswer.map((v) => v.guest.firstName)).toEqual(
      expect.arrayContaining(['Fatima', 'Sara']),
    );
    expect(dash.arrivals.map((v) => v.guest.firstName)).toEqual(['Aisha', 'Noor']);
    expect(dash.staysHosted).toBe(1);
  });

  it('never shows the guest contact or date of birth', async () => {
    const [view] = (await getDashboard(host, now)).needsAnswer;
    expect(view.guest).not.toHaveProperty('contact');
    expect(view.guest).not.toHaveProperty('birthDate');
  });

  it('shows another host nothing of Maryam’s', async () => {
    expect(await getHostStay('member-zeynep', 'stay-1080', now)).toBeNull();
    expect(await acceptRequest('member-zeynep', 'stay-1080', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
  });
});

describe('answering a request', () => {
  it('accepting confirms it and closes overlapping requests', async () => {
    const first = await request('2029-01-01', '2029-02-01');
    const second = await request('2029-01-15', '2029-02-15');
    expect(await acceptRequest(host, first, now)).toEqual({ ok: true, closed: 1 });
    expect((await getStay(layla.id, first, now))?.status).toBe('confirmed');
    expect((await getStay(layla.id, second, now))?.status).toBe('declined');
  });

  it('declining keeps the reason from the guest', async () => {
    const id = await request('2029-03-01', '2029-04-01');
    expect(await declineRequest(host, id, 'notFit', now)).toEqual({ ok: true });
    const guestView = await getStay(layla.id, id, now);
    expect(guestView?.status).toBe('declined');
    expect(guestView?.stay).not.toHaveProperty('declineReason');
    expect((await getHostStay(host, id, now))?.stay.declineReason).toBe('notFit');
  });

  it('a question restarts the clock once', async () => {
    const id = await request('2029-05-01', '2029-06-01');
    expect(await askGuest(host, id, ' ', now)).toEqual({ ok: false, reason: 'empty' });
    expect(await askGuest(host, id, 'Do you arrive before 22:00?', now)).toEqual({ ok: true });
    const view = await getStay(layla.id, id, now);
    expect(view?.status).toBe('question');
    expect(view?.stay.clockRestarted).toBe(true);
    expect(await askGuest(host, id, 'Another?', now)).toEqual({ ok: false, reason: 'notAllowed' });
  });

  it('the host can cancel a confirmed stay', async () => {
    const id = await request('2029-07-01', '2029-07-10');
    await acceptRequest(host, id, now);
    expect(await cancelAsHost(host, id, 'ill', 'Sorry', now)).toEqual({ ok: true });
    expect((await getStay(layla.id, id, now))?.status).toBe('cancelledByHost');
  });
});

describe('listings', () => {
  it('goes from draft to review to live', async () => {
    const draft = await createDraft(host);
    expect(await submitForReview(host, draft.id, now)).toEqual({ ok: false, reason: 'notAllowed' });
    const saved = await saveDraft(host, draft.id, {
      ...draft.draft,
      roomType: 'private',
      bathroom: 'private',
      womenOnly: 'full',
      title: 'Garden room',
      description: 'Calm.',
      photos: ['1', '2', '3'],
    });
    expect(saved.ok && saved.listing.stepsDone).toBe(1);
    await saveDraft(host, draft.id, {
      ...draft.draft,
      roomType: 'private',
      bathroom: 'private',
      womenOnly: 'full',
      title: 'Garden room',
      description: 'Calm.',
      photos: ['1', '2', '3', '4', '5'],
      free: true,
      why: 'reward',
      cancellation: 'moderate',
      address: { city: 'Istanbul', country: 'Türkiye', neighbourhood: 'Fatih', street: 'Street 1' },
    });
    expect((await submitForReview(host, draft.id, now)).ok).toBe(true);
    expect((await saveDraft(host, draft.id, draft.draft)).ok).toBe(false);
    // A moderator decides it in the admin console (Stage 1.8).
    const decided = await decideListing(
      { id: 'staff-moderator', name: 'Elif S.', role: 'moderator', dutyUntil: '22:00' },
      draft.id,
      { kind: 'changes', fixes: ['Crop photo 4'], message: 'Almost ready.' },
      now,
    );
    expect(decided.ok).toBe(true);
    expect((await getHostListing(host, draft.id))?.state).toBe('changesNeeded');
  });

  it('pausing hides the listing from search and from booking', async () => {
    expect((await setPaused(host, 'room-near-university', true)).ok).toBe(true);
    expect((await getSearchableListings()).map((l) => l.id)).not.toContain('room-near-university');
    await expect(request('2029-09-01', '2029-10-01')).rejects.toThrow();
    expect((await setPaused(host, 'room-near-university', false)).ok).toBe(true);
    expect((await getSearchableListings()).map((l) => l.id)).toContain('room-near-university');
  });
});

describe('calendar', () => {
  it('shows booked nights and lets her close a free day', async () => {
    const today = isoDay(now);
    const [row] = await getCalendar(host, today, 7, now);
    expect(row.days.find((d) => d.date === addDays(today, 2))).toMatchObject({
      state: 'booked',
      guest: 'Aisha',
    });
    const day = addDays(today, 10);
    expect((await toggleDay(host, 'room-near-university', day, now)).ok).toBe(true);
    const [after] = await getCalendar(host, day, 1, now);
    expect(after.days[0].state).toBe('closed');
    expect((await toggleDay(host, 'room-near-university', addDays(today, 2), now)).ok).toBe(false);
  });
});
