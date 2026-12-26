import 'server-only';
import type { Dispute, DisputeOutcome, StaffMember } from '@/types/admin';
import type { Listing } from '@/types/listing';
import type { Stay, StayStatus } from '@/types/stay';
import { adminStore } from '../../store/admin';
import { listingStore } from '../../store/listings';
import { stayStore } from '../../store/stays';
import { getAllListings } from '../listings';
import { notify } from '../notices';
import { audit, memberName, memberNames, may } from './core';

/**
 * Bookings (Stage 1.8). Payment is never on Maskan, so there is nothing to refund: the
 * desk records the outcome of a dispute and can flag the listing for a re-check.
 */

/** What the status column shows, plus "cancelled" by either side. */
export const BOOKING_STATUSES = [
  'dispute',
  'incident',
  'requested',
  'question',
  'confirmed',
  'completed',
  'cancelled',
  'cancelledByGuest',
  'cancelledByHost',
  'cancelledByMaskan',
  'declined',
  'expired',
  'withdrawn',
] as const satisfies readonly (StayStatus | 'dispute' | 'incident' | 'cancelled')[];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface BookingFilter {
  /** Stays with at least one day in this period; either end may be open. */
  from?: string;
  to?: string;
  city?: string;
  status?: BookingStatus;
}

export interface BookingRow {
  stay: Stay;
  listing: Listing;
  guestName: string;
  hostName: string;
  dispute?: Dispute;
}

function row(
  stay: Stay,
  guestName: string,
  listings: Listing[],
  disputes: Dispute[],
): BookingRow | null {
  const listing = listings.find((l) => l.id === stay.listingId);
  if (!listing) return null;
  return {
    stay,
    listing,
    guestName,
    hostName: listing.host.firstName,
    dispute: disputes.find((d) => d.stayId === stay.id),
  };
}

function hasStatus({ stay, dispute }: BookingRow, status: BookingStatus): boolean {
  switch (status) {
    case 'dispute':
      return dispute?.status === 'open';
    case 'incident':
      return !!dispute?.incident;
    case 'cancelled':
      return (
        stay.status === 'cancelledByGuest' ||
        stay.status === 'cancelledByHost' ||
        stay.status === 'cancelledByMaskan'
      );
    default:
      return stay.status === status;
  }
}

/** The bookings that match, and every city there is a booking in, for the filter. */
export async function getBookings(
  filter: BookingFilter,
): Promise<{ rows: BookingRow[]; cities: string[] }> {
  const [stays, listings, disputes] = await Promise.all([
    stayStore().all(),
    getAllListings(),
    adminStore().disputes(),
  ]);
  const nameOf = await memberNames(stays.map((s) => s.guestId));
  const all = stays
    .map((s) => row(s, nameOf(s.guestId), listings, disputes))
    .filter((r): r is BookingRow => !!r);
  const rows = all
    .filter(
      (r) =>
        (!filter.from || r.stay.checkOut >= filter.from) &&
        (!filter.to || r.stay.checkIn <= filter.to) &&
        (!filter.city || r.listing.city === filter.city) &&
        (!filter.status || hasStatus(r, filter.status)),
    )
    .sort(
      (a, b) =>
        Number(b.dispute?.status === 'open') - Number(a.dispute?.status === 'open') ||
        b.stay.checkIn.localeCompare(a.stay.checkIn) ||
        // Then by id: the table's pages never repeat or skip a row.
        a.stay.id.localeCompare(b.stay.id),
    );
  const cities = [...new Set(all.map((r) => r.listing.city))].sort((a, b) => a.localeCompare(b));
  return { rows, cities };
}

export async function getBooking(stayId: string): Promise<BookingRow | null> {
  const stay = await stayStore().get(stayId);
  if (!stay) return null;
  return row(
    stay,
    await memberName(stay.guestId),
    await getAllListings(),
    await adminStore().disputes(),
  );
}

export interface DisputeDecision {
  outcome: DisputeOutcome;
  incident: boolean;
  recheckListing: boolean;
  message: string;
}

export type DisputeResult =
  { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' | 'decided' | 'message' };

export async function decideDispute(
  by: StaffMember,
  id: string,
  decision: DisputeDecision,
  now: Date,
): Promise<DisputeResult> {
  if (!(await may(by, 'bookings'))) return { ok: false, reason: 'notAllowed' };
  const dispute = (await adminStore().disputes()).find((d) => d.id === id);
  if (!dispute) return { ok: false, reason: 'notFound' };
  if (dispute.status !== 'open') return { ok: false, reason: 'decided' };
  if (!decision.message.trim()) return { ok: false, reason: 'message' };
  Object.assign(dispute, {
    status: 'decided',
    outcome: decision.outcome,
    incident: decision.incident,
    recheckListing: decision.recheckListing,
    message: decision.message.trim(),
    decidedBy: by.id,
  });
  await adminStore().saveDispute(dispute);
  const stay = await stayStore().get(dispute.stayId);
  // Both read the same words, in their accounts.
  const hostId = stay && (await listingStore().get(stay.listingId))?.host.hostId;
  for (const memberId of [stay?.guestId, hostId]) {
    if (!memberId) continue;
    await notify(
      memberId,
      { kind: 'message', by: by.id, text: dispute.message, title: stay?.reference },
      now,
    );
  }
  if (decision.recheckListing && stay) {
    // A live listing goes back to a person.
    const record = await listingStore().get(stay.listingId);
    if (record?.host.state === 'live' && !record.removed) {
      await listingStore().update(record.host.id, {
        state: 'underReview',
        submittedAt: now.toISOString(),
      });
    }
  }
  await audit(by.id, 'decidedDispute', stay?.reference ?? id, decision.outcome, now, {
    kind: 'stay',
    id: dispute.stayId,
  });
  return { ok: true };
}
