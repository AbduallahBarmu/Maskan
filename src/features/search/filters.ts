import type { IconName } from '@/components/Icon';
import { applyQuickFilters, nightlyUsd, type QuickFilter } from '@/lib/listings';
import type { RoomType } from '@/types/hosting';
import type { Listing } from '@/types/listing';

/** A price range in US dollars per night, both ends included. */
export interface PriceRange {
  min: number;
  max: number;
}

export interface SearchFilters {
  /** Yes-or-no filters; all must match. */
  quick: ReadonlySet<QuickFilter>;
  /** Stay types; any one may match. Empty for any type. */
  stayTypes: ReadonlySet<RoomType>;
  /** Null for any price. */
  price: PriceRange | null;
}

export const emptyFilters: SearchFilters = {
  quick: new Set(),
  stayTypes: new Set(),
  price: null,
};

/** A pill above the results: a yes-or-no filter. Labels: `search.pills`. */
export interface Pill {
  id: Extract<
    QuickFilter,
    | 'womenOnly'
    | 'hijabi'
    | 'free'
    | 'masjid'
    | 'metro'
    | 'familyFriendly'
    | 'longTerm'
    | 'paid'
    | 'arabic'
    | 'noPets'
  >;
  icon: IconName;
}

/** Pills above the results, in order. */
export const pills: readonly Pill[] = [
  { id: 'womenOnly', icon: 'shield' },
  { id: 'hijabi', icon: 'moon' },
  { id: 'free', icon: 'heart' },
  { id: 'masjid', icon: 'mosque' },
  { id: 'metro', icon: 'tram' },
  { id: 'familyFriendly', icon: 'users' },
  { id: 'longTerm', icon: 'clock' },
  { id: 'paid', icon: 'coin' },
  { id: 'arabic', icon: 'globe' },
  { id: 'noPets', icon: 'paw' },
];

export const stayTypes: readonly RoomType[] = ['private', 'shared', 'entire', 'suite'];

/** The dollar range the slider covers: from 0 to the dearest dollar-priced stay, in tens. */
export function priceBounds(listings: Listing[]): PriceRange {
  const prices = listings.flatMap((l) => nightlyUsd(l.price) ?? []);
  const top = Math.max(0, ...prices);
  return { min: 0, max: Math.ceil(top / 10) * 10 };
}

export function applyFilters(listings: Listing[], filters: SearchFilters): Listing[] {
  const { price } = filters;
  return applyQuickFilters(listings, filters.quick).filter((listing) => {
    if (
      filters.stayTypes.size > 0 &&
      !(listing.stayType && filters.stayTypes.has(listing.stayType))
    )
      return false;
    if (price) {
      const nightly = nightlyUsd(listing.price);
      if (nightly === null || nightly < price.min || nightly > price.max) return false;
    }
    return true;
  });
}

export function toggle<T>(set: ReadonlySet<T>, item: T): Set<T> {
  const next = new Set(set);
  if (next.has(item)) next.delete(item);
  else next.add(item);
  return next;
}

/** Whether a pill is on. */
export function pillOn(filters: SearchFilters, pill: Pill): boolean {
  return filters.quick.has(pill.id);
}

/** The filters with a pill switched. */
export function togglePill(filters: SearchFilters, pill: Pill): SearchFilters {
  return { ...filters, quick: toggle(filters.quick, pill.id) };
}

/** One string per set of filters, so the sidebar can start over when they change. */
export function filterKey(filters: SearchFilters): string {
  return [
    [...filters.quick].sort().join(','),
    [...filters.stayTypes].sort().join(','),
    filters.price ? `${filters.price.min}-${filters.price.max}` : '',
  ].join('|');
}

/** The cities she can pick under Where. */
export const SEARCH_CITIES = ['Istanbul', 'Cairo', 'Makkah', 'London'] as const;

/** Where search starts when the address names no city. */
export const DEFAULT_CITY = SEARCH_CITIES[0];

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Check in and check out from the address (`?in=…&out=…`): both real days, check out
 * after check in. Anything else means any dates.
 */
export function searchDates(
  checkIn: string | null | undefined,
  checkOut: string | null | undefined,
): { checkIn: string; checkOut: string } | null {
  const real = (day: string | null | undefined): day is string =>
    !!day && ISO_DAY.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`));
  if (!real(checkIn) || !real(checkOut) || checkOut <= checkIn) return null;
  return { checkIn, checkOut };
}
