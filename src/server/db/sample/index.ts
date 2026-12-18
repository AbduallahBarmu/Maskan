import { LISTING_STEPS } from '@/lib/hosting-rules';
import { countryOf, isStayCity, streetOf } from '@/lib/places';
import type { HostListing, ListingAddress, ListingDraft } from '@/types/hosting';
import type { Listing } from '@/types/listing';
import type { ListingRecord } from '../../store/listings';
import { hostListings } from './hosting';
import { listings } from './listings';
import { addresses } from './stays';

/** A live sample listing's address, as its host would have entered it. */
function addressOf(listing: Listing): ListingAddress | undefined {
  if (!isStayCity(listing.city)) return undefined;
  const line = addresses[listing.id];
  return {
    city: listing.city,
    country: countryOf(listing.city),
    neighbourhood: listing.neighbourhood,
    street: line
      ? streetOf(line, listing.neighbourhood, listing.city)
      : '[Street, building and door]',
  };
}

/**
 * Sample content for a local or test database: loaded by the seed (`npm run db:reset`)
 * and by the unit tests' in-memory stores. The app itself never reads this folder.
 */

/** A live listing that has no draft in the sample hosting data gets one from its page. */
function draftFromListing(l: Listing): ListingDraft {
  return {
    roomType: l.stayType,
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
    maxNights: l.maxNights,
    booking: l.instantBook ? 'instant' : 'request',
    whoMayAsk: l.trustedGuestsOnly ? 'trusted' : 'verified',
    amenities: l.amenities,
    quietHours: '',
    guestHours: '',
    whoLivesHere: '',
    pets: l.pets ? 'cat' : 'none',
    masjidMinutes: l.masjidMinutes,
    transportMinutes: l.transportMinutes,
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
        stepsDone: LISTING_STEPS,
        draft: draftFromListing(l),
      },
    );
    const address = addressOf(l);
    if (address && !host.draft.address) host.draft.address = address;
    return { host, listing: copy(l), removed: false };
  });
  const drafts = hostListings
    .filter((h) => !h.listingId)
    .map((h): ListingRecord => ({ host: copy(h), removed: false }));
  return [...published, ...drafts];
}
