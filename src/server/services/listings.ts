import 'server-only';
import type { Listing } from '@/types/listing';
import { hostListings, removedListings } from '../mock/hosting';
import { listings } from '../mock/listings';
import { contentHidden } from './admin/visibility';

/** A deleted or banned host's rooms are gone; a held host's too, if a moderator chose. */
function hostGone(listing: Listing): boolean {
  return contentHidden(listing.host.memberId);
}

/**
 * Listings service. Today it reads sample data; in Phase 4 the same functions
 * query PostgreSQL, so pages and components do not change.
 */
export async function getListings(): Promise<Listing[]> {
  return listings.filter((listing) => !hostGone(listing));
}

export async function getListing(id: string): Promise<Listing | undefined> {
  const listing = listings.find((l) => l.id === id);
  return listing && !hostGone(listing) ? listing : undefined;
}

export async function getListingIds(): Promise<string[]> {
  return listings.map((listing) => listing.id);
}

/** A host paused it: hidden from search and closed to new bookings. */
export async function isPaused(listingId: string): Promise<boolean> {
  return hostListings.some((l) => l.listingId === listingId && l.state === 'paused');
}

/** Its host removed it: the listing page is gone; past stays keep their history. */
export async function isRemoved(listingId: string): Promise<boolean> {
  return removedListings.has(listingId);
}

/** Listings guests can find and book: every listing that is not paused. */
export async function getSearchableListings(): Promise<Listing[]> {
  const paused = new Set(hostListings.filter((l) => l.state === 'paused').map((l) => l.listingId));
  return listings.filter(
    (listing) => !paused.has(listing.id) && !removedListings.has(listing.id) && !hostGone(listing),
  );
}

/** Days a host closed on her calendar, as one-night ranges. */
export async function getClosedNights(
  listingId: string,
): Promise<Array<{ checkIn: string; checkOut: string }>> {
  const closed = hostListings.find((l) => l.listingId === listingId)?.draft.closedDates ?? [];
  return closed.map((date) => ({
    checkIn: date,
    checkOut: new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10),
  }));
}
