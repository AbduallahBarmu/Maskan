import { describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import { listings } from '@/server/db/sample/listings';
import { plans } from '@/server/db/sample/plans';
import { stays } from '@/server/db/sample/stays';
import { getListings } from '@/server/services/listings';
import { getPublicProfile } from '@/server/services/members';
import { deleteAccount, exportData, upcomingStays } from '@/server/services/privacy';
import { getReviewsAbout } from '@/server/services/reviews';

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
