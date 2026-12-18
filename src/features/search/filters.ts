import type { IconName } from '@/components/Icon';
import type { PriceRange, QuickFilter, StaySearch } from '@/lib/listings';
import { STAY_CITIES } from '@/lib/places';
import type { RoomType } from '@/types/hosting';

export type { PriceRange } from '@/lib/listings';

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

/** The cities she can pick under Where: the cities hosts can list in. */
export const SEARCH_CITIES = STAY_CITIES;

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

/** Where and when she is looking. Empty dates mean any dates. */
export interface SearchPlace {
  city: string;
  checkIn: string;
  checkOut: string;
}

const listParam = <T extends string>(value: string | null, allowed: readonly T[]): T[] =>
  (value ?? '').split(',').filter((v): v is T => (allowed as readonly string[]).includes(v));

const dollars = (value: string | null): number | null => {
  if (value === null || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/**
 * The page address as filters: `city`, `in`, `out`, `f` (pills), `type` (stay types) and
 * `min`/`max` (dollars a night). Anything unknown or malformed is left out, so the
 * server can trust what it gets.
 */
export function readSearch(params: URLSearchParams): {
  filters: SearchFilters;
  place: SearchPlace;
} {
  const dates = searchDates(params.get('in'), params.get('out'));
  const min = dollars(params.get('min'));
  const max = dollars(params.get('max'));
  return {
    filters: {
      quick: new Set(
        listParam(
          params.get('f'),
          pills.map((p) => p.id),
        ),
      ),
      stayTypes: new Set(listParam(params.get('type'), stayTypes)),
      price: min !== null && max !== null && min <= max ? { min, max } : null,
    },
    place: {
      city: params.get('city')?.trim() || DEFAULT_CITY,
      checkIn: dates?.checkIn ?? '',
      checkOut: dates?.checkOut ?? '',
    },
  };
}

/** The filters as a page address; the opposite of readSearch. */
export function writeSearch(filters: SearchFilters, place: SearchPlace): URLSearchParams {
  const query = new URLSearchParams({ city: place.city });
  if (place.checkIn && place.checkOut) {
    query.set('in', place.checkIn);
    query.set('out', place.checkOut);
  }
  if (filters.quick.size > 0) query.set('f', [...filters.quick].join(','));
  if (filters.stayTypes.size > 0) query.set('type', [...filters.stayTypes].join(','));
  if (filters.price) {
    query.set('min', String(filters.price.min));
    query.set('max', String(filters.price.max));
  }
  return query;
}

/** What the database is asked. */
export function toStaySearch(filters: SearchFilters, place: SearchPlace): StaySearch {
  const dates = searchDates(place.checkIn, place.checkOut);
  return {
    city: place.city,
    ...(dates && { dates }),
    quick: [...filters.quick],
    stayTypes: [...filters.stayTypes],
    price: filters.price,
  };
}
