import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { emptyDraft } from '@/lib/hosting-rules';
import { resetDb } from '@/server/db/connect';
import { listingAmenities, listingLocations, listings } from '@/server/db/schema';
import { seed } from '@/server/db/seed';
import { pills, stayTypes } from '@/features/search/filters';
import { matchesSearch, type StaySearch } from '@/lib/listings';
import { addDays, isoDay } from '@/lib/stay-rules';
import { getSearchableListings, priceCeiling, searchStays } from '@/server/services/listings';
import { getSavedIds, getSavedListings, setSaved } from '@/server/services/saved';
import { listingStore } from '@/server/store/listings';
import { memberStore } from '@/server/store/members';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

const NOW = new Date();
/** A day counted from today, as the sample data dates its upcoming stays. */
const day = (n: number) => addDays(isoDay(NOW), n);
const any: StaySearch = { quick: [], stayTypes: [], price: null };
const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe('search by dates, in the database', () => {
  it('leaves out a stay confirmed on any of the nights, and keeps the rest', async () => {
    // Maryam's room is booked from day 25 to day 84 of the sample; Sena's has a question.
    const free = ids(
      await searchStays({ ...any, dates: { checkIn: day(45), checkOut: day(49) } }, NOW),
    );
    expect(free).not.toContain('room-near-university');
    expect(free).toContain('bright-room-by-the-sea');
  });

  it('frees the night the guest checks out', async () => {
    const free = ids(
      await searchStays({ ...any, dates: { checkIn: day(84), checkOut: day(86) } }, NOW),
    );
    expect(free).toContain('room-near-university');
  });

  it('leaves out a day the host closed', async () => {
    await listingStore().setClosed('bright-room-by-the-sea', '2027-06-10', true);
    const dates = { checkIn: '2027-06-09', checkOut: '2027-06-11' };
    expect(ids(await searchStays({ ...any, dates }, NOW))).not.toContain('bright-room-by-the-sea');
    await listingStore().setClosed('bright-room-by-the-sea', '2027-06-10', false);
    expect(ids(await searchStays({ ...any, dates }, NOW))).toContain('bright-room-by-the-sea');
  });
});

describe('search filters, in the database', () => {
  it('agrees with the plain-code filters on every pill and stay type', async () => {
    const all = await getSearchableListings();
    const searches: StaySearch[] = [
      ...pills.map((pill) => ({ ...any, quick: [pill.id] })),
      ...stayTypes.map((type) => ({ ...any, stayTypes: [type] })),
      { ...any, quick: ['masjid', 'metro'] },
      { ...any, price: { min: 0, max: 20 } },
      { ...any, price: { min: 30, max: 50 } },
    ];
    for (const search of searches) {
      const expected = ids(all.filter((listing) => matchesSearch(listing, search)));
      expect(ids(await searchStays(search, NOW)), JSON.stringify(search)).toEqual(expected);
    }
  });

  it('finds stays within 10 minutes of a masjid or a stop from the number columns', async () => {
    expect(ids(await searchStays({ ...any, quick: ['metro'] }, NOW))).toEqual([
      'room-near-university',
      'guesthouse-sultanahmet',
      'bright-room-by-the-sea',
    ]);
  });

  it('matches the city in any letter case, and only that city', async () => {
    expect(await searchStays({ ...any, city: 'istanbul' }, NOW)).toHaveLength(4);
    expect(await searchStays({ ...any, city: 'Cairo' }, NOW)).toHaveLength(0);
  });

  it('tops the price slider at the dearest dollar stay in the city, in tens', async () => {
    expect(await priceCeiling('Istanbul')).toBe(50);
    expect(await priceCeiling('Cairo')).toBe(0);
  });

  it('refuses walking minutes outside 0 to 120', async () => {
    await expect(
      db.execute(sql`update listings set masjid_minutes = 500 where id = 'family-spare-room'`),
    ).rejects.toThrow();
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
    expect(row.masjidMinutes).toBeNull();
    const ticked = await db
      .select({ amenity: listingAmenities.amenity })
      .from(listingAmenities)
      .where(eq(listingAmenities.listingId, created.id));
    expect(ticked.map((a) => a.amenity).sort()).toEqual(['familyFriendly', 'separateBed']);
  });

  it('publishing writes the address from the address step, street kept apart', async () => {
    const created = await listingStore().create('member-sena', emptyDraft());
    await listingStore().update(created.id, {
      draft: {
        ...emptyDraft(),
        title: 'Room by the tram',
        address: {
          city: 'Istanbul',
          country: 'Türkiye',
          neighbourhood: 'Beşiktaş',
          street: 'Çırağan Caddesi 5, door 2',
        },
      },
    });
    await listingStore().publish(created.id, new Date());
    const [where] = await db
      .select()
      .from(listingLocations)
      .where(eq(listingLocations.listingId, created.id));
    expect(where).toMatchObject({
      address: 'Çırağan Caddesi 5, door 2, Beşiktaş, Istanbul',
      street: 'Çırağan Caddesi 5, door 2',
      neighbourhood: 'Beşiktaş',
      city: 'Istanbul',
      country: 'Türkiye',
    });
    expect(await listingStore().address(created.id)).toBe(
      'Çırağan Caddesi 5, door 2, Beşiktaş, Istanbul',
    );
  });

  it('opens a listing approved before the address step with its address filled in', async () => {
    const record = await listingStore().get('room-near-university');
    expect(record?.host.draft.address).toEqual({
      city: 'Istanbul',
      country: 'Türkiye',
      neighbourhood: 'Fatih',
      street: '[Street, building and door]',
    });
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
