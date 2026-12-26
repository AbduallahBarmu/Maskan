import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, isoDay } from '@/lib/stay-rules';
import { resetDb } from '@/server/db/connect';
import { availability, stays } from '@/server/db/schema';
import { seed } from '@/server/db/seed';
import { getAuditLog } from '@/server/services/admin/core';
import { deleteListing, getListingQueue, getListingsOf } from '@/server/services/admin/listings';
import { getListing, isRemoved, searchStays } from '@/server/services/listings';
import { getStay } from '@/server/services/stays';
import { listingStore } from '@/server/store/listings';
import { noticeStore } from '@/server/store/notices';
import { stayStore } from '@/server/store/stays';
import type { StaffMember } from '@/types/admin';
import type { ListingState } from '@/types/hosting';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const moderator = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
} as StaffMember;
const now = new Date();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('deleting a listing, in the database', () => {
  it('cancels its bookings, frees their nights, tells the women and logs it', async () => {
    const id = 'room-near-university';
    const today = isoDay(now);
    const past = 'stay-0940';
    const upcoming = (await stayStore().forListings([id])).filter(
      (s) => s.status === 'confirmed' && s.checkIn > today,
    );
    expect(upcoming.length).toBeGreaterThan(1);
    const before = await getStay('member-aisha', past, now);
    expect(before?.status).toBe('completed');

    expect(await deleteListing(moderator, id, 'Not a real home.', now)).toEqual({ ok: true });

    for (const s of upcoming) {
      expect((await stayStore().get(s.id))?.status, s.id).toBe('cancelledByMaskan');
      const nights = await db.select().from(availability).where(eq(availability.requestId, s.id));
      expect(nights, s.id).toEqual([]);
      const [row] = await db.select().from(stays).where(eq(stays.requestId, s.id));
      expect(row.cancelledBy).toBe('maskan');
      expect(row.hostCancelReason).toBeNull();
      const told = await noticeStore().forMember(s.guestId);
      expect(told.some((n) => n.kind === 'stayCancelled' && n.subject?.id === s.id)).toBe(true);
    }
    // A request that was never confirmed closes too, and gets no stay row.
    expect((await stayStore().get('stay-1080'))?.status).toBe('cancelledByMaskan');
    expect(await db.select().from(stays).where(eq(stays.requestId, 'stay-1080'))).toEqual([]);

    expect((await getStay('member-aisha', past, now))?.status).toBe('completed');
    expect((await noticeStore().forMember('member-maryam'))[0]).toMatchObject({
      kind: 'listingDeleted',
      text: 'Not a real home.',
    });
    expect((await getAuditLog({ action: 'deletedListing' }))[0]).toMatchObject({
      staffId: moderator.id,
    });
    const found = await searchStays(
      { city: 'Istanbul', quick: [], stayTypes: [], price: null },
      now,
    );
    expect(found.map((l) => l.id)).not.toContain(id);
    // Its record is kept, for the stays.
    expect(await isRemoved(id)).toBe(true);
    expect(await getListing(id)).toBeDefined();
  });

  it.each<ListingState>(['draft', 'underReview', 'changesNeeded', 'live', 'paused', 'rejected'])(
    'works on one that is %s, and it stays deleted',
    async (state) => {
      const { id } = await listingStore().create('member-zeynep', {
        ...(await listingStore().get('hl-zeynep-balcony'))!.host.draft,
        closedDates: [],
      });
      await listingStore().update(id, { state });
      expect((await getListingsOf(moderator, 'member-zeynep')).map((l) => l.id)).toContain(id);
      expect((await deleteListing(moderator, id, 'Not a real home.', now)).ok).toBe(true);
      // As a colleague's decision saved a moment later would.
      await listingStore().update(id, { state: 'live' });
      await listingStore().publish(id, now);
      expect(await isRemoved(id)).toBe(true);
      expect((await getListingsOf(moderator, 'member-zeynep')).map((l) => l.id)).not.toContain(id);
      expect((await getListingQueue('live', now)).map((v) => v.listing.id)).not.toContain(id);
    },
  );

  it('keeps the nights of a stay that has begun', async () => {
    const id = 'family-spare-room';
    const today = isoDay(now);
    await stayStore().insert({
      id: 'stay-here-now',
      reference: 'MSK-7777',
      listingId: id,
      guestId: 'member-noor',
      checkIn: today,
      checkOut: addDays(today, 2),
      guests: 1,
      message: '',
      shareWithContacts: false,
      status: 'confirmed',
      instant: true,
      sentAt: now.toISOString(),
      confirmedAt: now.toISOString(),
    });
    expect((await deleteListing(moderator, id, 'Not a real home.', now)).ok).toBe(true);
    const view = await getStay('member-noor', 'stay-here-now', now);
    expect(view?.status).toBe('confirmed');
    expect(view?.address).toBeTruthy();
    const [held] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(availability)
      .where(eq(availability.requestId, 'stay-here-now'));
    expect(held.n).toBe(1);
  });
});
