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

export const quickFilterLabels: Array<{ id: QuickFilter; label: string }> = [
  { id: 'womenOnly', label: 'Fully women-only' },
  { id: 'free', label: 'Free' },
  { id: 'paid', label: 'Paid' },
  { id: 'masjid', label: 'Masjid within 10 min' },
  { id: 'prayer', label: 'Prayer space' },
  { id: 'halal', label: 'Halal kitchen' },
  { id: 'arabic', label: 'Speaks Arabic' },
  { id: 'noPets', label: 'No pets' },
  { id: 'instant', label: 'Instant book' },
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
