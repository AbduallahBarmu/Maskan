import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, isoDay } from '@/lib/stay-rules';
import { sampleListingRecords } from '@/server/db/sample';
import { sampleAdminRecords } from '@/server/db/sample/admin';
import {
  decideListing,
  deleteListing,
  getListingDeletion,
  getListingQueue,
  getListingReview,
  getListingsOf,
  LISTING_CHECKS,
} from '@/server/services/admin/listings';
import { getAuditLog } from '@/server/services/admin/core';
import { saveRoleSettings } from '@/server/services/admin/roles';
import { cancelForDeleted } from '@/server/services/deleted-listings';
import { acceptRequest, countHostCancellations } from '@/server/services/hosting';
import { getSearchableListings, isRemoved } from '@/server/services/listings';
import { getStay } from '@/server/services/stays';
import { adminStore, memoryAdminStore, setAdminStore } from '@/server/store/admin';
import { listingStore, memoryListingStore, setListingStore } from '@/server/store/listings';
import { memoryNoticeStore, noticeStore, setNoticeStore } from '@/server/store/notices';
import { memoryStayStore, setStayStore, stayStore } from '@/server/store/stays';
import type { StaffMember } from '@/types/admin';
import type { ListingState } from '@/types/hosting';
import type { Stay } from '@/types/stay';

const now = new Date();
const today = isoDay(now);
const staff = (id: string, role: StaffMember['role']) => ({ id, name: id, role }) as StaffMember;
const moderator = staff('staff-moderator', 'moderator');
const admin = staff('staff-mariam', 'supervisor');
const owner = staff('staff-admin', 'owner');

const LISTING = 'room-near-university';
const HOST = 'member-maryam';

const stay = (id: string, over: Partial<Stay>): Stay => ({
  id,
  reference: `MSK-${id}`,
  listingId: LISTING,
  guestId: 'member-layla',
  checkIn: addDays(today, 10),
  checkOut: addDays(today, 12),
  guests: 1,
  message: 'Salam',
  shareWithContacts: false,
  status: 'confirmed',
  instant: false,
  sentAt: now.toISOString(),
  confirmedAt: now.toISOString(),
  ...over,
});
const waiting = { confirmedAt: undefined, expiresAt: addDays(today, 1) + 'T23:00:00.000Z' };

beforeEach(() => {
  setListingStore(memoryListingStore(sampleListingRecords()));
  setNoticeStore(memoryNoticeStore());
  setAdminStore(memoryAdminStore(sampleAdminRecords()));
  setStayStore(
    memoryStayStore([
      stay('later', { guestId: 'member-aisha' }),
      stay('tomorrow', { checkIn: addDays(today, 1), checkOut: addDays(today, 3) }),
      stay('arriving', { guestId: 'member-noor', checkIn: today, checkOut: addDays(today, 1) }),
      stay('past', { checkIn: addDays(today, -9), checkOut: addDays(today, -7) }),
      stay('asked', { guestId: 'member-sara', status: 'requested', ...waiting }),
      stay('question', { guestId: 'member-fatima', status: 'question', ...waiting }),
      stay('held', {
        guestId: 'member-hatice',
        status: 'requested',
        confirmedAt: undefined,
        heldForReport: { reportId: 'report-1', leftMs: 1 },
      }),
      stay('elsewhere', { listingId: 'family-spare-room' }),
    ]),
  );
});

const statuses = async () =>
  Object.fromEntries((await stayStore().all()).map((s) => [s.id, s.status]));
const kinds = async (id: string) => (await noticeStore().forMember(id)).map((n) => n.kind);

describe('staff delete a listing', () => {
  const states: ListingState[] = [
    'draft',
    'underReview',
    'changesNeeded',
    'live',
    'paused',
    'rejected',
  ];
  it.each(states)('that is %s', async (state) => {
    await listingStore().update(LISTING, { state });
    expect(await deleteListing(moderator, LISTING, 'Not a real home.', now)).toEqual({ ok: true });
    expect(await isRemoved(LISTING)).toBe(true);
    expect((await getSearchableListings()).map((l) => l.id)).not.toContain(LISTING);
    expect(await getListingReview(LISTING, now)).toBeNull();
    for (const filter of ['waiting', 'live', 'paused', 'changes', 'rejected'] as const) {
      const rows = await getListingQueue(filter, now);
      expect(rows.map((r) => r.listing.id)).not.toContain(LISTING);
    }
    expect((await getListingsOf(moderator, HOST)).map((l) => l.id)).not.toContain(LISTING);
  });

  it('cancels what is still to come, and leaves past stays and one that has begun', async () => {
    const view = await getListingDeletion(admin, LISTING, now);
    expect(view).toMatchObject({ bookings: 2, requests: 3, staying: [{ id: 'arriving' }] });
    expect((await deleteListing(admin, LISTING, 'Unsafe door lock.', now)).ok).toBe(true);
    expect(await statuses()).toEqual({
      later: 'cancelledByMaskan',
      tomorrow: 'cancelledByMaskan',
      arriving: 'confirmed',
      past: 'confirmed',
      asked: 'cancelledByMaskan',
      question: 'cancelledByMaskan',
      held: 'cancelledByMaskan',
      elsewhere: 'confirmed',
    });
    expect(await getStay('member-layla', 'past', now)).toMatchObject({ status: 'completed' });
    expect(await getStay('member-noor', 'arriving', now)).toMatchObject({ status: 'confirmed' });
    expect(await countHostCancellations(HOST, now)).toBe(0);
  });

  it('tells each guest without the reason, and the host with it', async () => {
    await deleteListing(admin, LISTING, '  Unsafe door lock.  ', now);
    expect(await kinds('member-aisha')).toEqual(['stayCancelled']);
    expect(await kinds('member-sara')).toEqual(['requestCancelled']);
    expect(await kinds('member-noor')).toEqual([]);
    const [guest] = await noticeStore().forMember('member-aisha');
    expect(guest.subject).toEqual({ kind: 'stay', id: 'later' });
    expect(JSON.stringify(guest)).not.toContain('door lock');
    expect(await noticeStore().forMember(HOST)).toMatchObject([
      { kind: 'listingDeleted', text: 'Unsafe door lock.' },
    ]);
  });

  it('writes who, what and why to the audit log', async () => {
    await deleteListing(moderator, LISTING, 'Not a real home.', now);
    const [entry] = await getAuditLog({ action: 'deletedListing' });
    expect(entry).toMatchObject({
      staffId: moderator.id,
      about: 'Room near the university',
      link: { kind: 'member', id: HOST },
    });
    expect(entry.reason).toContain('Not a real home.');
    expect(entry.reason).toContain('bookings cancelled: 2, requests closed: 3');
  });
});

describe('a deletion the server refuses', () => {
  it('without a reason, with one too long, or one that names who reported her', async () => {
    const refused = async (reason: string) => {
      const result = await deleteListing(moderator, LISTING, reason, now);
      expect(await isRemoved(LISTING)).toBe(false);
      return result.ok ? null : result.reason;
    };
    expect(await refused('   ')).toBe('reason');
    expect(await refused('a'.repeat(501))).toBe('reasonTooLong');
    // Noor reported Maryam's listing (report-5).
    expect(await refused('Noor told us about a deposit.')).toBe('namesReporter');
    expect((await statuses()).later).toBe('confirmed');
  });

  it('a listing that is gone already, or never was', async () => {
    const notFound = { ok: false, reason: 'notFound' };
    await deleteListing(moderator, LISTING, 'Not a real home.', now);
    expect(await deleteListing(moderator, LISTING, 'Again.', now)).toEqual(notFound);
    expect(await kinds(HOST)).toEqual(['listingDeleted']);
    expect(await deleteListing(moderator, 'no-such-room', 'Why not.', now)).toEqual(notFound);
  });

  it('a role an owner switched it off for, until she switches it on again', async () => {
    const set = (allowed: boolean) =>
      saveRoleSettings(
        owner,
        'moderator',
        [{ permission: 'deleteListings', allowed, was: !allowed }],
        now,
        { role: 'Moderator', permission: (p) => p },
      );
    expect((await set(false)).ok).toBe(true);
    expect(await deleteListing(moderator, LISTING, 'Not a real home.', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(await getListingDeletion(moderator, LISTING, now)).toBeNull();
    expect(await isRemoved(LISTING)).toBe(false);
    expect(await getListingDeletion(admin, LISTING, now)).not.toBeNull();
    expect((await set(true)).ok).toBe(true);
    expect((await deleteListing(moderator, LISTING, 'Not a real home.', now)).ok).toBe(true);
  });

  it('shows a host’s drafts only to staff who approve or delete listings', async () => {
    expect((await getListingsOf(moderator, HOST)).map((l) => l.state)).toContain('draft');
    await adminStore().savePermissions('moderator', [
      { permission: 'listings', allowed: false },
      { permission: 'deleteListings', allowed: false },
    ]);
    expect(await getListingsOf(moderator, HOST)).toEqual([]);
  });
});

describe('at the same moment as a deletion', () => {
  it('an approval does not bring the listing back', async () => {
    await listingStore().update(LISTING, { state: 'underReview' });
    await listingStore().remove(LISTING);
    await listingStore().update(LISTING, { state: 'live' });
    await listingStore().publish(LISTING, now);
    expect(await isRemoved(LISTING)).toBe(true);
    const approve = { kind: 'approve' as const, checks: [...LISTING_CHECKS] };
    expect(await decideListing(moderator, LISTING, approve, now)).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });

  it('a host cannot accept a request left on it, and a stay that slipped in is cancelled', async () => {
    await listingStore().remove(LISTING);
    expect(await acceptRequest(HOST, 'asked', now)).toEqual({ ok: false, reason: 'notAllowed' });
    expect(await cancelForDeleted((await stayStore().get('later'))!, now)).toBe(true);
    expect((await statuses()).later).toBe('cancelledByMaskan');
    expect(await cancelForDeleted((await stayStore().get('elsewhere'))!, now)).toBe(false);
  });

  it('a deletion that stopped half way is finished by trying again, telling nobody twice', async () => {
    const update = stayStore().update;
    let calls = 0;
    stayStore().update = async (id, patch) => {
      if (++calls === 2) throw new Error('database gone');
      return update(id, patch);
    };
    await expect(deleteListing(moderator, LISTING, 'Not a real home.', now)).rejects.toThrow();
    stayStore().update = update;
    expect(await isRemoved(LISTING)).toBe(true);
    expect((await deleteListing(moderator, LISTING, 'Not a real home.', now)).ok).toBe(true);
    expect((await getListingDeletion(owner, LISTING, now)) ?? 'gone').toBe('gone');
    expect(Object.values(await statuses()).filter((s) => s === 'cancelledByMaskan')).toHaveLength(
      5,
    );
    for (const id of ['member-aisha', 'member-layla', 'member-sara'])
      expect(await kinds(id), id).toHaveLength(1);
    expect(await kinds(HOST)).toEqual(['listingDeleted']);
    expect(await getAuditLog({ action: 'deletedListing' })).toHaveLength(1);
  });
});
