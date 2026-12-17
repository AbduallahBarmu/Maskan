import type { HostListing, ListingDraft } from '@/types/hosting';
import type { Listing } from '@/types/listing';
import type { ListingRecord } from '../../store/listings';
import { hostListings } from './hosting';
import { listings } from './listings';

/**
 * Sample content for a local or test database: loaded by the seed (`npm run db:reset`)
 * and by the unit tests' in-memory stores. The app itself never reads this folder.
 */

/** A live listing that has no draft in the sample hosting data gets one from its page. */
function draftFromListing(l: Listing): ListingDraft {
  return {
    roomType: l.roomSummary.startsWith('Shared') ? 'shared' : 'private',
    bathroom: l.roomSummary.includes('shared bathroom') ? 'shared' : 'private',
    womenOnly: l.homeType === 'women-only-scheduled' ? 'scheduled' : 'full',
    title: l.title,
    description: l.details?.en?.roomDescription ?? '',
    photos: [l.photo.src],
    free: l.price.amount === null,
    amount: l.price.amount ?? undefined,
    period: l.price.period,
    currency: l.price.currency,
    why: l.price.amount === null ? 'reward' : 'both',
    closedDates: [],
    minNights: 1,
    maxNights: 90,
    booking: l.instantBook ? 'instant' : 'request',
    whoMayAsk: 'verified',
    amenities: [
      ...(l.prayerSpace ? (['prayerSpace'] as const) : []),
      ...(l.halalKitchen ? (['halalKitchen'] as const) : []),
    ],
    quietHours: '',
    guestHours: '',
    whoLivesHere: '',
    pets: l.pets ? 'cat' : 'none',
    masjidMinutes: l.masjidMinutes,
    cancellation: l.cancellation,
  };
}

/** Every sample listing, its host's side joined with its public page. Fresh copies. */
export function sampleListingRecords(): ListingRecord[] {
  const copy = <T>(value: T): T => structuredClone(value);
  const published = listings.map((l): ListingRecord => {
    const host: HostListing = copy(
      hostListings.find((h) => h.listingId === l.id) ?? {
        id: l.id,
        hostId: l.host.memberId,
        state: 'live',
        listingId: l.id,
        stepsDone: 6,
        draft: draftFromListing(l),
      },
    );
    return { host, listing: copy(l), removed: false };
  });
  const drafts = hostListings
    .filter((h) => !h.listingId)
    .map((h): ListingRecord => ({ host: copy(h), removed: false }));
  return [...published, ...drafts];
}
