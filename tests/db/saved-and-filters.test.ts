import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { emptyDraft } from '@/lib/hosting-rules';
import { resetDb } from '@/server/db/connect';
import { listingFeatures, listings } from '@/server/db/schema';
import { seed } from '@/server/db/seed';
import { getSearchableListings } from '@/server/services/listings';
import { getSavedIds, getSavedListings, setSaved } from '@/server/services/saved';
import { freeBetween } from '@/server/services/stays';
import { listingStore } from '@/server/store/listings';
import { memberStore } from '@/server/store/members';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('search by dates', () => {
  it('leaves out a stay confirmed on any of the nights, and keeps the rest', async () => {
    const all = await getSearchableListings();
    // Maryam's room is booked from 12 Jan to 12 Mar 2027; Sena's has only a question.
    const free = await freeBetween(
      all,
      { checkIn: '2027-02-01', checkOut: '2027-02-05' },
      new Date(),
    );
    expect(free.map((l) => l.id)).not.toContain('room-near-university');
    expect(free.map((l) => l.id)).toContain('bright-room-by-the-sea');
  });

  it('frees the night the guest checks out', async () => {
    const all = await getSearchableListings();
    const free = await freeBetween(
      all,
      { checkIn: '2027-03-12', checkOut: '2027-03-14' },
      new Date(),
    );
    expect(free.map((l) => l.id)).toContain('room-near-university');
  });
});

describe('what search filters on', () => {
  it('reads stay type, amenities, longest stay and the host’s hijab choice', async () => {
    const guesthouse = (await listingStore().get('guesthouse-sultanahmet'))?.listing;
    expect(guesthouse).toMatchObject({
      stayType: 'private',
      maxNights: 14,
      transportMinutes: 4,
      amenities: ['prayerSpace', 'halalKitchen', 'wifi', 'separateBed', 'femaleOnlyFloor'],
      host: { wearsHijab: true, completedStays: 6 },
    });
  });

  it('publishing keeps the stay type and the new amenities from the host’s answers', async () => {
    const created = await listingStore().create('member-sena', emptyDraft());
    const draft = {
      ...emptyDraft(),
      title: 'Garden suite',
      roomType: 'suite' as const,
      amenities: ['separateBed', 'familyFriendly'] as const,
    };
    await listingStore().update(created.id, {
      draft: { ...draft, amenities: [...draft.amenities] },
    });
    await listingStore().publish(created.id, new Date());
    const [row] = await db.select().from(listings).where(eq(listings.id, created.id));
    expect(row.stayType).toBe('suite');
    const features = await db
      .select({ feature: listingFeatures.feature })
      .from(listingFeatures)
      .where(eq(listingFeatures.listingId, created.id));
    expect(features.map((f) => f.feature).sort()).toEqual(['familyFriendly', 'separateBed']);
  });

  it('saves the hijab choice from her profile', async () => {
    expect((await memberStore().get('member-sena'))?.wearsHijab).toBeFalsy();
    await memberStore().update('member-sena', { wearsHijab: true });
    expect((await memberStore().get('member-sena'))?.wearsHijab).toBe(true);
  });
});

describe('saved stays', () => {
  it('saves once, lists newest first and unsaves', async () => {
    await setSaved('member-layla', 'family-spare-room', true);
    await setSaved('member-layla', 'family-spare-room', true);
    await setSaved('member-layla', 'guesthouse-sultanahmet', true);
    expect(await getSavedIds('member-layla')).toEqual([
      'guesthouse-sultanahmet',
      'family-spare-room',
    ]);
    expect((await getSavedListings('member-layla')).map((l) => l.id)).toEqual([
      'guesthouse-sultanahmet',
      'family-spare-room',
    ]);
    await setSaved('member-layla', 'family-spare-room', false);
    expect(await getSavedIds('member-layla')).toEqual(['guesthouse-sultanahmet']);
  });

  it('refuses a stay no one can find', async () => {
    expect(await setSaved('member-layla', 'hl-second-room', true)).toEqual({
      ok: false,
      reason: 'notFound',
    });
    expect(await getSavedIds('member-layla')).not.toContain('hl-second-room');
  });
});
