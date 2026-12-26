import 'server-only';
import { currentStatus, isoDay, isWaiting } from '@/lib/stay-rules';
import type { Stay } from '@/types/stay';
import { listingStore, type ListingRecord } from '../store/listings';
import { stayStore } from '../store/stays';
import { notify } from './notices';

/**
 * What staff deleting a listing does to its bookings. Apart from the admin services, so
 * booking and accepting can use it too: either may finish just after a deletion.
 */

export interface AffectedStays {
  /** Confirmed, and starting after today: cancelled. */
  bookings: Stay[];
  /** Still waiting for the host: closed. */
  requests: Stay[];
  /** Her check-in day has come: the stay goes on, with its address and chat. */
  staying: Stay[];
}

export async function affectedStays(listingId: string, now: Date): Promise<AffectedStays> {
  const today = isoDay(now);
  const stays = await stayStore().forListings([listingId]);
  const confirmed = stays.filter((s) => currentStatus(s, now) === 'confirmed');
  return {
    bookings: confirmed.filter((s) => s.checkIn > today),
    requests: stays.filter((s) => isWaiting(currentStatus(s, now))),
    staying: confirmed.filter((s) => s.checkIn <= today),
  };
}

export const listingTitle = ({ host, listing }: ListingRecord): string =>
  listing?.title || host.draft.title || 'Listing';

/**
 * Maskan cancels a stay whose listing is gone, and tells the guest: never why. She is told
 * first, and once, so trying again after a failure leaves nobody untold.
 */
export async function cancelByMaskan(
  stay: Stay,
  kind: 'stayCancelled' | 'requestCancelled',
  title: string,
  by: string,
  now: Date,
): Promise<void> {
  await notify(
    stay.guestId,
    { kind, by, title, subject: { kind: 'stay', id: stay.id } },
    now,
    `ntc-deleted-${stay.id}`,
  );
  await stayStore().update(stay.id, {
    status: 'cancelledByMaskan',
    expiresAt: undefined,
    heldForReport: undefined,
  });
}

/**
 * After a stay is booked or accepted: if its listing was removed meanwhile, the stay is
 * cancelled. True when it was.
 */
export async function cancelForDeleted(stay: Stay, now: Date): Promise<boolean> {
  const record = await listingStore().get(stay.listingId);
  if (!record?.removed) return false;
  await cancelByMaskan(stay, 'requestCancelled', listingTitle(record), 'system', now);
  return true;
}
