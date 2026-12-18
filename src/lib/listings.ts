import type { Translator } from '@/i18n/types';
import type { Listing, ListingDetailsCopy, Locale, Price } from '@/types/listing';

export interface PriceParts {
  /** "$260", "₺11,000" or "Free". */
  amount: string;
  /** "a month", or "stay" for a free stay. */
  unit: string;
}

/** "$260" or "₺11,000". */
export function formatMoney(amount: number, currency: Price['currency'], t: Translator<never>) {
  return t(`price.money.${currency}`, { amount: amount.toLocaleString('en-US') });
}

export function priceParts(price: Price, t: Translator<never>): PriceParts {
  if (price.amount === null) return { amount: t('price.free'), unit: t('price.freeUnit') };
  return {
    amount: formatMoney(price.amount, price.currency, t),
    unit: t(`price.period.${price.period}`),
  };
}

/** The listing title in a language, for page titles. */
export function listingTitle(listing: Listing, locale: Locale): string {
  return listing.details?.[locale]?.title ?? listing.title;
}

/**
 * Page copy for a listing in a language. Listings without written details get a
 * plain version built from their card facts; sections with nothing to say stay hidden.
 */
export function listingCopy(
  listing: Listing,
  locale: Locale,
  t: Translator<never>,
): ListingDetailsCopy {
  const written = listing.details?.[locale] ?? listing.details?.en;
  if (written) return written;
  const area = `${listing.neighbourhood}, ${listing.city}`;
  const languages = listing.hostLanguages.map((language) => t(`common.languages.${language}`));
  const spoken =
    languages.length > 1
      ? t('common.listJoin', {
          first: languages.slice(0, -1).join(', '),
          last: languages[languages.length - 1],
        })
      : (languages[0] ?? '');
  return {
    title: listing.title,
    area,
    hostSummary: t('listing.fallback.speaks', { languages: spoken }),
    hostBio: '',
    roomDescription: '',
    room: [{ icon: 'door', label: listing.roomSummary }],
    nearby: listing.keys.filter((key) => key.icon !== 'globe'),
    rules: [],
    gallery: [listing.photo],
    guestsHint: t('listing.fallback.guestsHint', { count: listing.maxGuests }),
    mapCaption: t('listing.fallback.mapCaption', { area, minutes: listing.masjidMinutes }),
  };
}

export type QuickFilter =
  | 'womenOnly'
  | 'free'
  | 'paid'
  | 'masjid'
  | 'metro'
  | 'prayer'
  | 'halal'
  | 'arabic'
  | 'noPets'
  | 'instant'
  | 'hijabi'
  | 'familyFriendly'
  | 'longTerm'
  | 'wifi'
  | 'separateBed'
  | 'femaleOnlyFloor'
  | 'idVerified'
  | 'trusted'
  | 'hostedFive';

/** A stay of a month or more. */
export const LONG_TERM_NIGHTS = 30;

const quickFilterTests: Record<QuickFilter, (listing: Listing) => boolean> = {
  womenOnly: (l) => l.homeType === 'women-only',
  free: (l) => l.price.amount === null,
  paid: (l) => l.price.amount !== null,
  masjid: (l) => l.masjidMinutes <= 10,
  metro: (l) => l.transportMinutes !== undefined && l.transportMinutes <= 10,
  prayer: (l) => l.prayerSpace,
  halal: (l) => l.halalKitchen,
  arabic: (l) => l.hostLanguages.includes('Arabic'),
  noPets: (l) => !l.pets,
  instant: (l) => l.instantBook,
  hijabi: (l) => l.host.wearsHijab,
  familyFriendly: (l) => l.amenities.includes('familyFriendly'),
  longTerm: (l) => l.maxNights >= LONG_TERM_NIGHTS,
  wifi: (l) => l.amenities.includes('wifi'),
  separateBed: (l) => l.amenities.includes('separateBed'),
  femaleOnlyFloor: (l) => l.amenities.includes('femaleOnlyFloor'),
  // Every host passed the ID check before she could list; a pending one would not match.
  idVerified: (l) => l.host.tier !== 'pending',
  trusted: (l) => l.host.tier === 'trusted',
  hostedFive: (l) => l.host.completedStays >= 5,
};

/**
 * Price per night in US dollars, for the price range: a week is 7 nights and a month 30.
 * Free stays are 0. Stays priced in another currency have no dollar price (null).
 */
export function nightlyUsd(price: Price): number | null {
  if (price.amount === null) return 0;
  if (price.currency !== 'USD') return null;
  const nights = { night: 1, week: 7, month: 30 }[price.period];
  return price.amount / nights;
}

export function applyQuickFilters(items: Listing[], active: ReadonlySet<QuickFilter>): Listing[] {
  return items.filter((listing) => [...active].every((key) => quickFilterTests[key](listing)));
}

const DAY = 24 * 60 * 60 * 1000;

export function addMonths(iso: string, months: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const start = Date.parse(checkIn);
  const end = Date.parse(checkOut);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return Math.round((end - start) / DAY);
}

export interface StayCost {
  /** "2 months × $260" */
  label: string;
  total: string;
}

/** Total for a stay. Maskan takes no fee and never takes payment. */
export function stayCost(
  price: Price,
  checkIn: string,
  checkOut: string,
  t: Translator<never>,
): StayCost | null {
  const nights = nightsBetween(checkIn, checkOut);
  if (nights === 0) return null;
  if (price.amount === null) {
    return { label: t('price.nights', { count: nights }), total: t('price.free') };
  }
  const perPeriod = { night: 1, week: 7, month: 30 }[price.period];
  const units = Math.max(1, Math.round(nights / perPeriod));
  return {
    label: t('price.units', {
      count: units,
      unit: t(`price.unit.${price.period}`, { count: units }),
      amount: formatMoney(price.amount, price.currency, t),
    }),
    total: formatMoney(price.amount * units, price.currency, t),
  };
}

/** "12 Jan" or "12 January". */
export function formatDayMonth(
  iso: string,
  locale: Locale = 'en',
  month: 'short' | 'long' = 'short',
): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  void locale;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month,
    timeZone: 'UTC',
  });
}
