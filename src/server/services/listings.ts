import 'server-only';
import type { StaySearch } from '@/lib/listings';
import type { Listing } from '@/types/listing';
import { listingStore, type ListingRecord } from '../store/listings';
import { contentHidden, hiddenAmong } from './admin/visibility';

/** A deleted or banned host's rooms are gone; a held host's too, if a moderator chose. */
async function withoutGoneHosts(list: Listing[]): Promise<Listing[]> {
  const gone = await hiddenAmong(list.map((l) => l.host.memberId));
  return list.filter((l) => !gone.has(l.host.memberId));
}

const published = (records: ListingRecord[]) =>
  records.flatMap((r) => (r.listing ? [r.listing] : []));

/**
 * Every listing with a public page, paused and removed ones included, so past stays keep
 * their room. Search uses searchStays.
 */
export async function getListings(): Promise<Listing[]> {
  return withoutGoneHosts(published(await listingStore().all()));
}

export async function getListing(id: string): Promise<Listing | undefined> {
  const listing = (await listingStore().get(id))?.listing;
  return listing && !(await contentHidden(listing.host.memberId)) ? listing : undefined;
}

/** A host paused it: hidden from search and closed to new bookings. */
export async function isPaused(listingId: string): Promise<boolean> {
  const record = await listingStore().get(listingId);
  return !!record && !record.removed && record.host.state === 'paused';
}

/** Its host removed it: the listing page is gone; past stays keep their history. */
export async function isRemoved(listingId: string): Promise<boolean> {
  return (await listingStore().get(listingId))?.removed ?? false;
}

/** Listings guests can find and book: live, not paused or removed. */
export async function getSearchableListings(): Promise<Listing[]> {
  return searchStays({ quick: [], stayTypes: [], price: null }, new Date());
}

/** Ids of the stays that match, hidden hosts left out. The filters run in the database. */
async function matchingIds(search: StaySearch, now: Date): Promise<string[]> {
  const found = await listingStore().search(search, now);
  const gone = await hiddenAmong(new Set(found.map((f) => f.hostId)));
  return found.filter((f) => !gone.has(f.hostId)).map((f) => f.id);
}

/** The Stays page: live stays that match, oldest first. */
export async function searchStays(search: StaySearch, now: Date): Promise<Listing[]> {
  const ids = await matchingIds(search, now);
  const byId = new Map(
    (await listingStore().records(ids)).flatMap((r) => (r.listing ? [[r.host.id, r.listing]] : [])),
  );
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** How many stays match: the filter sidebar's count before she applies it. */
export async function countStays(search: StaySearch, now: Date): Promise<number> {
  return (await matchingIds(search, now)).length;
}

/** The price slider's top, in tens of dollars a night, for the city's live stays. */
export async function priceCeiling(city: string): Promise<number> {
  return Math.ceil((await listingStore().maxNightlyUsd(city)) / 10) * 10;
}

/** Days a host closed on her calendar, as one-night ranges. */
export async function getClosedNights(
  listingId: string,
): Promise<Array<{ checkIn: string; checkOut: string }>> {
  const closed = (await listingStore().get(listingId))?.host.draft.closedDates ?? [];
  return closed.map((date) => ({
    checkIn: date,
    checkOut: new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10),
  }));
}

/**
 * Every listing with a public page, whatever its host's standing: for records, reviews
 * and the admin console, never for search.
 */
export async function getAllListings(): Promise<Listing[]> {
  return published(await listingStore().all());
}

/** Every host's side of every listing that is not removed: for the admin console. */
export async function getAllHostListings(): Promise<import('@/types/hosting').HostListing[]> {
  return (await listingStore().all()).filter((r) => !r.removed).map((r) => r.host);
}
