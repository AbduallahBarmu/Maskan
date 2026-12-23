import { describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import { events } from '@/server/db/sample/events';
import { listings } from '@/server/db/sample/listings';
import { plans } from '@/server/db/sample/plans';
import { stays } from '@/server/db/sample/stays';
import { getListings } from '@/server/services/listings';
import { getPublicProfile } from '@/server/services/members';
import { deleteAccount, exportData, upcomingStays } from '@/server/services/privacy';
import { getReviewsAbout } from '@/server/services/reviews';
import { eventStore } from '@/server/store/events';
import { planStore } from '@/server/store/plans';
import { stayStore } from '@/server/store/stays';

const member = (id: string) => members.find((m) => m.id === id)!;
const now = new Date();

describe('exportData', () => {
  it('holds her data, and only her own messages', async () => {
    const layla = member('member-layla');
    const data = await exportData(layla, now);
    expect(data.profile.id).toBe(layla.id);
    expect(data.stays.every((s) => s.guestId === layla.id)).toBe(true);
    expect(data.messages.length).toBeGreaterThan(0);
    expect(JSON.stringify(data)).not.toContain('salam-istanbul');
  });

  it('says why staff refused a trip or event, never who did', async () => {
    const layla = member('member-layla');
    const plan = { ...plans[0], id: 'refused-plan', posterId: layla.id };
    const event = { ...events[0], id: 'refused-event', organizerId: layla.id };
    const refused = { state: 'rejected' as const, rejectedBy: 'staff-moderator' };
    await planStore().insert({ ...plan, ...refused, rejectionReason: 'Names a hotel' });
    await eventStore().insert({ ...event, ...refused, rejectionReason: 'The venue is mixed' });
    // As she downloads it.
    const copy = JSON.stringify(await exportData(layla, now));
    expect(copy).toContain('Names a hotel');
    expect(copy).toContain('The venue is mixed');
    expect(copy).not.toContain('rejectedBy');
    expect(copy).not.toMatch(/"staff-/);
  });
});

describe('exportData and other women', () => {
  it('leaves out what a host told only Maskan', async () => {
    const layla = member('member-layla');
    const stay = (await stayStore().all()).find((s) => s.guestId === layla.id)!;
    await stayStore().insert({
      ...stay,
      id: 'stay-private',
      reference: 'MSK-7777',
      status: 'declined',
      declineReason: 'safety',
      hostCancelReason: 'safety',
      heldForReport: { reportId: 'report-secret', leftMs: 1000 },
    });
    const copy = JSON.stringify(await exportData(layla, now));
    expect(copy).toContain('MSK-7777');
    expect(copy).not.toMatch(/declineReason|hostCancelReason|heldForReport|report-secret/);
  });

  it('leaves out other women in a trip: their words, who they are, why it was refused', async () => {
    const layla = member('member-layla');
    const ask = {
      status: 'accepted' as const,
      role: 'member' as const,
      requestedAt: plans[0].createdAt,
    };
    await planStore().insert({
      ...plans[0],
      id: 'joined-plan',
      posterId: 'member-zeynep',
      state: 'rejected',
      rejectionReason: 'Only for the poster',
      members: [
        { ...ask, memberId: layla.id, message: 'My own words' },
        { ...ask, memberId: 'member-noor', message: 'Words of another woman' },
      ],
    });
    const data = await exportData(layla, now);
    const plan = data.plans.find((p) => p.id === 'joined-plan')!;
    expect(plan.members.map((m) => m.message)).toEqual(['My own words']);
    expect(plan.companionCount).toBe(1);
    expect(JSON.stringify(plan)).not.toMatch(/Words of another woman|Only for the poster|noor/);
  });
});

describe('deleteAccount', () => {
  it('is refused while she has a stay still to come', async () => {
    const layla = member('member-layla');
    expect(await upcomingStays(layla.id, now)).toBeGreaterThan(0);
    expect(await deleteAccount(layla, now)).toMatchObject({ ok: false, reason: 'upcomingStays' });
    expect(layla.deletedAt).toBeUndefined();
  });

  it('closes the account: no profile, no rooms, plans cancelled, reviews unsigned', async () => {
    const zeynep = member('member-zeynep');
    expect(await deleteAccount(zeynep, now)).toMatchObject({ ok: false, count: 1 });
    // Her stays are cancelled first, as the page asks.
    const hers = new Set(listings.filter((l) => l.host.memberId === zeynep.id).map((l) => l.id));
    for (const stay of stays) {
      if (hers.has(stay.listingId) || stay.guestId === zeynep.id) stay.status = 'cancelledByGuest';
    }
    expect(await upcomingStays(zeynep.id, now)).toBe(0);
    const posted = plans.find((p) => p.id === 'izmir-weekend')!;
    posted.posterId = zeynep.id;

    expect(await deleteAccount(zeynep, now)).toEqual({ ok: true });
    // Her password, sessions and contact go too (forgetSignIn): see tests/db/auth.test.ts.
    expect(zeynep.deletedAt).toBeDefined();
    expect(await getPublicProfile(zeynep.id, now)).toBeNull();
    expect((await getListings()).some((l) => l.host.memberId === zeynep.id)).toBe(false);
    expect(posted.cancelled).toBe(true);
    expect(
      (await getReviewsAbout('member-layla', now)).some((v) => v.authorName === 'Zeynep'),
    ).toBe(false);
  });
});
