import 'server-only';
import type { Dispute, DisputeOutcome, StaffMember } from '@/types/admin';
import type { Listing } from '@/types/listing';
import type { Stay } from '@/types/stay';
import { adminStore } from '../../store/admin';
import { listingStore } from '../../store/listings';
import { stayStore } from '../../store/stays';
import { getAllListings } from '../listings';
import { audit, memberName, memberNames } from './core';

/**
 * Bookings (Stage 1.8). Payment is never on Maskan, so there is nothing to refund: the
 * desk records the outcome of a dispute and can flag the listing for a re-check.
 */

export type BookingFilter = 'all' | 'disputes' | 'incidents' | 'cancelled';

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

export async function getBookings(filter: BookingFilter): Promise<BookingRow[]> {
  const keep: Record<BookingFilter, (r: BookingRow) => boolean> = {
    all: () => true,
    disputes: (r) => r.dispute?.status === 'open',
    incidents: (r) => !!r.dispute?.incident,
    cancelled: (r) => r.stay.status === 'cancelledByGuest' || r.stay.status === 'cancelledByHost',
  };
  const [stays, listings, disputes] = await Promise.all([
    stayStore().all(),
    getAllListings(),
    adminStore().disputes(),
  ]);
  const nameOf = await memberNames(stays.map((s) => s.guestId));
  return stays
    .map((s) => row(s, nameOf(s.guestId), listings, disputes))
    .filter((r): r is BookingRow => !!r && keep[filter](r))
    .sort(
      (a, b) =>
        Number(b.dispute?.status === 'open') - Number(a.dispute?.status === 'open') ||
        b.stay.checkIn.localeCompare(a.stay.checkIn),
    );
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
  { ok: true } | { ok: false; reason: 'notFound' | 'decided' | 'message' };

export async function decideDispute(
  by: StaffMember,
  id: string,
  decision: DisputeDecision,
  now: Date,
): Promise<DisputeResult> {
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
  await audit(by.id, 'decidedDispute', stay?.reference ?? id, decision.outcome, now);
  return { ok: true };
}
