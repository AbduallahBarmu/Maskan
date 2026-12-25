import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { decideListing, getListingQueue, LISTING_CHECKS } from '@/server/services/admin/listings';
import { saveDraft, submitForReview } from '@/server/services/hosting';
import { searchStays } from '@/server/services/listings';
import { listingStore } from '@/server/store/listings';
import type { StaffMember } from '@/types/admin';
import type { ListingDraft } from '@/types/hosting';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const moderator: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
  dutyUntil: '22:00',
};
const now = new Date();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

/** A sample listing's working copy, filled in as the editor's last step requires. */
const ready = (draft: ListingDraft): ListingDraft => ({
  ...draft,
  roomType: draft.roomType ?? 'private',
  bathroom: draft.bathroom ?? 'shared',
  womenOnly: draft.womenOnly ?? 'full',
  description: draft.description || 'A bright room.',
  // The sample photos, then names standing for ones still to upload: a send needs five.
  photos: [...draft.photos, 'p2', 'p3', 'p4', 'p5'].slice(0, Math.max(5, draft.photos.length)),
  free: draft.free ?? true,
  why: draft.why ?? 'reward',
  cancellation: draft.cancellation ?? 'flexible',
});

describe('approving a new listing, in the database', () => {
  it('one approval takes it out of Waiting and makes it live', async () => {
    const id = 'hl-hatice-roof';
    const { draft } = (await listingStore().get(id))!.host;
    expect((await listingStore().get(id))!.host.state).toBe('underReview');
    // As a host's upload leaves it: an address, and the photos stored, waiting for review.
    await listingStore().update(id, {
      draft: {
        ...draft,
        address: {
          city: 'Istanbul',
          country: 'Türkiye',
          neighbourhood: 'Sultanahmet',
          street: 'Roof Street 1',
        },
      },
    });
    for (const photo of draft.photos) {
      await listingStore().addPhoto(id, { id: photo, storageKey: `/sample/${photo}` });
    }

    expect(
      (await decideListing(moderator, id, { kind: 'approve', checks: [...LISTING_CHECKS] }, now))
        .ok,
    ).toBe(true);
    const after = await listingStore().get(id);
    expect(after!.host.state).toBe('live');
    const stays = await searchStays(
      { city: 'Istanbul', quick: [], stayTypes: [], price: null },
      now,
    );
    expect(stays.map((l) => l.id)).toContain(id);
    // Not read as changes to a live listing waiting for a second approval.
    expect(after!.host.submittedAt).toBeUndefined();
    const ids = async (filter: 'waiting' | 'live') =>
      (await getListingQueue(filter, now)).map((v) => v.listing.id);
    expect(await ids('waiting')).not.toContain(id);
    expect(await ids('live')).toContain(id);
    // A second press finds nothing left to decide.
    expect(
      await decideListing(moderator, id, { kind: 'approve', checks: [...LISTING_CHECKS] }, now),
    ).toEqual({ ok: false, reason: 'decided' });
  });
});

describe('changes to a live listing, in the database', () => {
  it('guests see the approved listing until a moderator approves the changes', async () => {
    const record = (await listingStore().all()).find(
      (r) => r.host.listingId === 'family-spare-room',
    )!;
    const { id, hostId } = record.host;
    const before = record.listing!.title;
    const draft = ready({ ...record.host.draft, title: 'Family room, now with a desk' });
    expect(draft.photos.length).toBeGreaterThanOrEqual(5);

    expect((await saveDraft(hostId, id, draft)).ok).toBe(true);
    expect((await submitForReview(hostId, id, now)).ok).toBe(true);
    let now1 = await listingStore().get(id);
    expect(now1!.host.state).toBe('live');
    expect(now1!.listing!.title).toBe(before);

    await decideListing(
      moderator,
      id,
      { kind: 'changes', fixes: ['Show the desk'], message: '' },
      now,
    );
    now1 = await listingStore().get(id);
    expect(now1!.host).toMatchObject({ state: 'live', fixes: ['Show the desk'] });
    expect(now1!.listing!.title).toBe(before);

    await submitForReview(hostId, id, now);
    expect(
      (await decideListing(moderator, id, { kind: 'approve', checks: [...LISTING_CHECKS] }, now))
        .ok,
    ).toBe(true);
    now1 = await listingStore().get(id);
    expect(now1!.host.state).toBe('live');
    expect(now1!.host.submittedAt).toBeUndefined();
    expect(now1!.listing!.title).toBe('Family room, now with a desk');
  });
});
