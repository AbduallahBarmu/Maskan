import 'server-only';
import type { Listing } from '@/types/listing';
import { listings } from '../mock/listings';

/**
 * Listings service. Today it reads sample data; in Phase 4 the same functions
 * query PostgreSQL, so pages and components do not change.
 */
export async function getListings(): Promise<Listing[]> {
  return listings;
}

export async function getListing(id: string): Promise<Listing | undefined> {
  return listings.find((listing) => listing.id === id);
}

export async function getListingIds(): Promise<string[]> {
  return listings.map((listing) => listing.id);
}
