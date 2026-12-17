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
  /** Neighbourhood, or '' for any. */
  area: string;
  /** Language the host speaks, or '' for any. */
  language: string;
}

export const emptyFilters: SearchFilters = {
  quick: new Set(),
  stayTypes: new Set(),
  price: null,
  area: '',
  language: '',
};

/** A pill above the results: a yes-or-no filter, or one stay type. Labels: `search.pills`. */
export type Pill =
  | {
      id: Extract<
        QuickFilter,
        | 'womenOnly'
        | 'hijabi'
        | 'free'
        | 'masjid'
        | 'familyFriendly'
        | 'longTerm'
        | 'paid'
        | 'arabic'
        | 'noPets'
        | 'instant'
      >;
      kind: 'quick';
      icon: IconName;
    }
  | { id: Extract<RoomType, 'private'>; kind: 'stay'; icon: IconName };

/** Pills above the results, in order: the design's seven, then the ones Maskan had. */
export const pills: readonly Pill[] = [
  { id: 'womenOnly', kind: 'quick', icon: 'shield' },
  { id: 'hijabi', kind: 'quick', icon: 'moon' },
  { id: 'free', kind: 'quick', icon: 'heart' },
  { id: 'private', kind: 'stay', icon: 'bed' },
  { id: 'masjid', kind: 'quick', icon: 'mosque' },
  { id: 'familyFriendly', kind: 'quick', icon: 'users' },
  { id: 'longTerm', kind: 'quick', icon: 'clock' },
  { id: 'paid', kind: 'quick', icon: 'coin' },
  { id: 'arabic', kind: 'quick', icon: 'globe' },
  { id: 'noPets', kind: 'quick', icon: 'paw' },
  { id: 'instant', kind: 'quick', icon: 'calendar' },
];

export const stayTypes: readonly RoomType[] = ['private', 'shared', 'entire', 'suite'];

/** Sidebar amenities, with their icons. Labels: `search.filters.amenities`. */
export const amenityFilters = [
  { id: 'wifi', icon: 'wifi' },
  { id: 'halal', icon: 'bowl' },
  { id: 'prayer', icon: 'mosque' },
  { id: 'separateBed', icon: 'bed' },
  { id: 'femaleOnlyFloor', icon: 'shield' },
] as const satisfies ReadonlyArray<{ id: QuickFilter; icon: IconName }>;

/** Sidebar host checks. Labels: `search.filters.host`. */
export const hostFilters = [
  'hijabi',
  'idVerified',
  'trusted',
  'hostedFive',
] as const satisfies readonly QuickFilter[];

/** Sidebar "More" section: every other pill, so each pill has its checkbox. */
export const moreFilters = [
  'womenOnly',
  'free',
  'masjid',
  'familyFriendly',
  'longTerm',
  'paid',
  'arabic',
  'noPets',
  'instant',
] as const satisfies readonly QuickFilter[];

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
    if (filters.area && listing.neighbourhood !== filters.area) return false;
    if (
      filters.language &&
      !listing.hostLanguages.includes(filters.language as Listing['hostLanguages'][number])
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
  return pill.kind === 'stay' ? filters.stayTypes.has(pill.id) : filters.quick.has(pill.id);
}

/** The filters with a pill switched. */
export function togglePill(filters: SearchFilters, pill: Pill): SearchFilters {
  return pill.kind === 'stay'
    ? { ...filters, stayTypes: toggle(filters.stayTypes, pill.id) }
    : { ...filters, quick: toggle(filters.quick, pill.id) };
}

/** One string per set of filters, so the sidebar can start over when they change. */
export function filterKey(filters: SearchFilters): string {
  return [
    [...filters.quick].sort().join(','),
    [...filters.stayTypes].sort().join(','),
    filters.price ? `${filters.price.min}-${filters.price.max}` : '',
    filters.area,
    filters.language,
  ].join('|');
}
