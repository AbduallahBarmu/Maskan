import { applyQuickFilters, type QuickFilter } from '@/lib/listings';
import type { Listing } from '@/types/listing';

export interface SearchFilters {
  quick: ReadonlySet<QuickFilter>;
  trustedOnly: boolean;
  /** Neighbourhood, or '' for any. */
  area: string;
  /** Language the host speaks, or '' for any. */
  language: string;
}

export const emptyFilters: SearchFilters = {
  quick: new Set(),
  trustedOnly: false,
  area: '',
  language: '',
};

/** Chips above the results, in order. Labels live in messages under `search.quick`. */
export const quickFilters: readonly QuickFilter[] = [
  'womenOnly',
  'free',
  'paid',
  'masjid',
  'prayer',
  'halal',
  'arabic',
  'noPets',
  'instant',
];

export function applyFilters(listings: Listing[], filters: SearchFilters): Listing[] {
  return applyQuickFilters(listings, filters.quick).filter(
    (listing) =>
      (!filters.trustedOnly || listing.host.tier === 'trusted') &&
      (!filters.area || listing.neighbourhood === filters.area) &&
      (!filters.language ||
        listing.hostLanguages.includes(filters.language as Listing['hostLanguages'][number])),
  );
}

export function toggle<T>(set: ReadonlySet<T>, item: T): Set<T> {
  const next = new Set(set);
  if (next.has(item)) next.delete(item);
  else next.add(item);
  return next;
}
