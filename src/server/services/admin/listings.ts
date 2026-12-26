import 'server-only';
import { removeDroppedPhotos } from '../photos';
import { LISTING_HOURS, timeLeft, type TimeLeft } from '@/lib/admin-rules';
import { awaitingReview, editsWaiting } from '@/lib/hosting-rules';
import type { StaffMember } from '@/types/admin';
import type { HostListing } from '@/types/hosting';
import type { Member } from '@/types/member';
import { listingStore } from '../../store/listings';
import { memberStore } from '../../store/members';
import { reportStore } from '../../store/reports';
import { reviewStore } from '../../store/reviews';
import { stayStore } from '../../store/stays';
import { affectedStays, cancelByMaskan, listingTitle } from '../deleted-listings';
import { getAllHostListings, getAllListings } from '../listings';
import { notify } from '../notices';
import { audit, may, namesReporter } from './core';

/** New listings go live only after a person checks them (Stage 1.8, D-12). */

export type ListingFilter = 'waiting' | 'live' | 'paused' | 'changes' | 'rejected';

export interface ListingReview {
  listing: HostListing;
  host: Member;
  /** Time left of 48 hours while it waits. */
  left: TimeLeft | null;
  /** The host's other live listings. */
  hostLive: number;
  /** Photos (1-based) that may show a door number, street sign or face. */
  watchPhotos: number[];
}

/**
 * Stand-in for the photo scan (Phase 4): flags photos by their file name. The real
 * scan looks for door numbers, street signs and faces in the picture.
 */
const RISKY_PHOTO = /door|street|sign|face|selfie|number/i;

function view(
  listing: HostListing,
  host: Member | undefined,
  now: Date,
  hostListings: HostListing[],
): ListingReview | null {
  if (!host) return null;
  return {
    listing,
    host,
    left:
      awaitingReview(listing) && listing.submittedAt
        ? timeLeft(listing.submittedAt, LISTING_HOURS, now)
        : null,
    hostLive: hostListings.filter((l) => l.hostId === host.id && l.state === 'live').length,
    watchPhotos: listing.draft.photos.flatMap((p, i) => (RISKY_PHOTO.test(p) ? [i + 1] : [])),
  };
}

export async function getListingQueue(filter: ListingFilter, now: Date): Promise<ListingReview[]> {
  const state = {
    waiting: 'underReview',
    live: 'live',
    paused: 'paused',
    changes: 'changesNeeded',
    rejected: 'rejected',
  }[filter];
  const hostListings = await getAllHostListings();
  const kept = hostListings
    // Changes to a live listing wait with the new listings.
    .filter((l) => (filter === 'waiting' ? awaitingReview(l) : l.state === state))
    .sort(
      // Then by id: the table's pages never repeat or skip a row.
      (a, b) =>
        (a.submittedAt ?? '').localeCompare(b.submittedAt ?? '') || a.id.localeCompare(b.id),
    );
  const hosts = await memberStore().getMany(kept.map((l) => l.hostId));
  return kept
    .map((l) => view(l, hosts.get(l.hostId), now, hostListings))
    .filter((v): v is ListingReview => !!v);
}

export async function getListingReview(id: string, now: Date): Promise<ListingReview | null> {
  const hostListings = await getAllHostListings();
  const listing = hostListings.find((l) => l.id === id);
  return listing ? view(listing, await memberStore().get(listing.hostId), now, hostListings) : null;
}

/** What the moderator ticks before she approves. */
export const LISTING_CHECKS = [
  'photos',
  'womenOnly',
  'hostVerified',
  'address',
  'rules',
  'price',
] as const;
export type ListingCheck = (typeof LISTING_CHECKS)[number];

export type ListingDecision =
  | { kind: 'approve'; checks: ListingCheck[] }
  | { kind: 'changes'; fixes: string[]; message: string }
  | { kind: 'reject'; reason: string };

export type ListingResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'notAllowed' | 'decided' | 'checks' | 'fixes' | 'reason' };

/**
 * Approve (every check ticked), ask for changes (her 48-hour clock stops until she sends
 * it again) or reject with a reason she reads on her listing.
 */
export async function decideListing(
  by: StaffMember,
  id: string,
  decision: ListingDecision,
  now: Date,
): Promise<ListingResult> {
  if (!(await may(by, 'listings'))) return { ok: false, reason: 'notAllowed' };
  const record = await listingStore().get(id);
  const listing = record && !record.removed ? record.host : undefined;
  if (!listing) return { ok: false, reason: 'notFound' };
  if (!awaitingReview(listing)) return { ok: false, reason: 'decided' };
  // Changes to a live or paused listing: whatever is decided, it stays as guests know it.
  const edits = editsWaiting(listing);
  // Read before publishing: approving changes keeps a paused listing paused.
  const stateBefore = listing.state;
  const title = listing.draft.title || 'Listing';
  if (decision.kind === 'approve') {
    if (LISTING_CHECKS.some((c) => !decision.checks.includes(c)))
      return { ok: false, reason: 'checks' };
    await removeDroppedPhotos(await listingStore().publish(id, now));
    // A colleague deleted it at the same moment: it stays deleted.
    if ((await listingStore().get(id))?.removed) return { ok: false, reason: 'notFound' };
    // Decided: out of the queue. Left set, a live listing reads as changes waiting.
    await listingStore().update(
      id,
      edits ? { state: stateBefore, submittedAt: null } : { submittedAt: null },
    );
    await audit(by.id, 'approvedListing', title, edits ? 'Changes' : undefined, now, {
      kind: 'listing',
      id,
    });
  } else if (decision.kind === 'changes') {
    const fixes = decision.fixes.map((f) => f.trim()).filter(Boolean);
    if (fixes.length === 0) return { ok: false, reason: 'fixes' };
    await listingStore().update(
      id,
      edits ? { fixes, submittedAt: null } : { state: 'changesNeeded', fixes },
    );
    await audit(by.id, 'askedChanges', title, fixes.join('; '), now, { kind: 'listing', id });
  } else {
    if (!decision.reason.trim()) return { ok: false, reason: 'reason' };
    await listingStore().update(id, {
      ...(edits ? { submittedAt: null } : { state: 'rejected' }),
      rejectionReason: decision.reason.trim(),
      rejectedBy: by.id,
    });
    await audit(by.id, 'rejectedListing', title, decision.reason, now, { kind: 'listing', id });
  }
  return { ok: true };
}

/** Everything of hers staff may look at or delete, drafts too, for her record. Newest last. */
export async function getListingsOf(
  by: Pick<StaffMember, 'role'>,
  hostId: string,
): Promise<HostListing[]> {
  if (!(await may(by, 'listings')) && !(await may(by, 'deleteListings'))) return [];
  return (await listingStore().forHost(hostId)).map((r) => r.host);
}

export interface ListingDeletion {
  listing: HostListing;
  host: Member;
  title: string;
  /** Confirmed stays that will be cancelled, and requests that will be closed. */
  bookings: number;
  requests: number;
  /** Stays whose check-in day has come: they go on. */
  staying: Array<{ id: string; reference: string }>;
}

/** What deleting it would do, for the page that asks staff to confirm. */
export async function getListingDeletion(
  by: Pick<StaffMember, 'role'>,
  id: string,
  now: Date,
): Promise<ListingDeletion | null> {
  if (!(await may(by, 'deleteListings'))) return null;
  const record = await listingStore().get(id);
  const host = record && (await memberStore().get(record.host.hostId));
  if (!record || record.removed || !host) return null;
  const { bookings, requests, staying } = await affectedStays(id, now);
  return {
    listing: record.host,
    host,
    title: listingTitle(record),
    bookings: bookings.length,
    requests: requests.length,
    staying: staying.map((s) => ({ id: s.id, reference: s.reference })),
  };
}

/** Longest reason for a deletion, which the host reads. */
export const DELETE_REASON_MAX = 500;

export type DeleteListingResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'notAllowed' | 'reason' | 'reasonTooLong' | 'namesReporter' };

/**
 * Staff delete a listing, whatever state it is in. It is hidden everywhere and its record
 * stays, so past stays keep their history. Its host reads the reason. Upcoming bookings and
 * open requests are cancelled, and each guest is told, never why.
 *
 * It is removed first, so nothing new can be booked meanwhile. If a cancellation fails,
 * deleting it again cancels the ones that are left.
 */
export async function deleteListing(
  by: StaffMember,
  id: string,
  reason: string,
  now: Date,
): Promise<DeleteListingResult> {
  if (!(await may(by, 'deleteListings'))) return { ok: false, reason: 'notAllowed' };
  const record = await listingStore().get(id);
  if (!record) return { ok: false, reason: 'notFound' };
  const why = reason.trim();
  if (!why) return { ok: false, reason: 'reason' };
  if (why.length > DELETE_REASON_MAX) return { ok: false, reason: 'reasonTooLong' };
  const hostId = record.host.hostId;
  if (await namesReporter(hostId, why)) return { ok: false, reason: 'namesReporter' };

  const title = listingTitle(record);
  const already = record.removed;
  await listingStore().remove(id);
  const { bookings, requests } = await affectedStays(id, now);
  if (already && bookings.length + requests.length === 0) return { ok: false, reason: 'notFound' };
  if (!already) {
    await audit(
      by.id,
      'deletedListing',
      title,
      `${why} (bookings cancelled: ${bookings.length}, requests closed: ${requests.length})`,
      now,
      // The listing's own page is gone: her record is what staff can still open.
      { kind: 'member', id: hostId },
    );
    await notify(hostId, { kind: 'listingDeleted', by: by.id, title, text: why }, now);
  }
  for (const stay of bookings) await cancelByMaskan(stay, 'stayCancelled', title, by.id, now);
  for (const stay of requests) await cancelByMaskan(stay, 'requestCancelled', title, by.id, now);
  return { ok: true };
}

export interface HostPerformance {
  host: Member;
  listings: number;
  /** Requests answered within 24 hours, 0 to 100; null with no requests. */
  answeredInTime: number | null;
  /** Average hours to answer; null with no answers. */
  replyHours: number | null;
  rating: number | null;
  reviews: number;
  complaints: number;
}

/** The last 90 days, from stays, reviews and reports. */
export async function getHostPerformance(now: Date): Promise<HostPerformance[]> {
  const since = now.getTime() - 90 * 86_400_000;
  const [listings, stays, reviews, reports] = await Promise.all([
    getAllListings(),
    stayStore().all(),
    reviewStore().all(),
    reportStore().all(),
  ]);
  const hostIds = [...new Set(listings.map((l) => l.host.memberId))];
  const hosts = await memberStore().getMany(hostIds);
  return hostIds
    .map((hostId) => {
      const host = hosts.get(hostId);
      if (!host || host.deletedAt) return null;
      const mine = listings.filter((l) => l.host.memberId === hostId).map((l) => l.id);
      const asked = stays.filter(
        (s) => mine.includes(s.listingId) && !s.instant && Date.parse(s.sentAt) >= since,
      );
      const answered = asked.filter((s) => s.confirmedAt);
      const hours = answered.map(
        (s) => (Date.parse(s.confirmedAt!) - Date.parse(s.sentAt)) / 3_600_000,
      );
      const about = reviews.filter((r) => r.aboutId === hostId && !r.deleted && !r.removed);
      return {
        host,
        listings: mine.length,
        answeredInTime:
          asked.length === 0
            ? null
            : Math.round((hours.filter((h) => h <= 24).length / asked.length) * 100),
        replyHours:
          hours.length === 0 ? null : Math.round(hours.reduce((a, b) => a + b, 0) / hours.length),
        rating:
          about.length === 0
            ? null
            : Math.round((about.reduce((t, r) => t + r.rating, 0) / about.length) * 10) / 10,
        reviews: about.length,
        complaints: reports.filter(
          (r) => r.subjectId === hostId && Date.parse(r.createdAt) >= since,
        ).length,
      };
    })
    .filter((v): v is HostPerformance => !!v)
    .sort(
      // Then by id: the table's pages never repeat or skip a row.
      (a, b) =>
        b.complaints - a.complaints ||
        (a.answeredInTime ?? 0) - (b.answeredInTime ?? 0) ||
        a.host.id.localeCompare(b.host.id),
    );
}
