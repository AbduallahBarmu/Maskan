import { listings } from '@/data/listings';
import type { Listing, ListingDetailsCopy, Locale, Price, PricePeriod } from '@/types/listing';

/** Mock data layer. Swap these for API calls once the backend exists. */
export async function getListings(): Promise<Listing[]> {
  return listings;
}

export async function getListing(id: string): Promise<Listing | undefined> {
  return listings.find((listing) => listing.id === id);
}

export function listingIds(): string[] {
  return listings.map((listing) => listing.id);
}

const periodWords: Record<Locale, Record<PricePeriod, string>> = {
  en: { night: 'a night', week: 'a week', month: 'a month' },
  ar: { night: 'في الليلة', week: 'في الأسبوع', month: 'في الشهر' },
};

export interface PriceParts {
  /** "$260", "₺11,000" or "Free". */
  amount: string;
  /** "a month", or "stay" for a free stay. */
  unit: string;
}

export function formatMoney(amount: number, currency: Price['currency'], locale: Locale = 'en') {
  if (locale === 'ar') {
    const n = amount.toLocaleString('en-US');
    return currency === 'USD' ? `${n} دولارًا` : `${n} ليرة`;
  }
  return `${currency === 'USD' ? '$' : '₺'}${amount.toLocaleString('en-US')}`;
}

export function priceParts(price: Price, locale: Locale = 'en'): PriceParts {
  if (price.amount === null) {
    return locale === 'ar' ? { amount: 'مجانًا', unit: 'إقامة' } : { amount: 'Free', unit: 'stay' };
  }
  return {
    amount: formatMoney(price.amount, price.currency, locale),
    unit: periodWords[locale][price.period],
  };
}

/** Short price for a map pin. */
export function pinLabel(price: Price): string {
  return priceParts(price).amount;
}

/**
 * Page copy for a listing in a language. Listings without written details get a
 * plain version built from their card facts; sections with nothing to say stay hidden.
 */
export function listingCopy(listing: Listing, locale: Locale): ListingDetailsCopy {
  const written = listing.details?.[locale] ?? listing.details?.en;
  if (written) return written;
  return {
    title: listing.title,
    area: `${listing.neighbourhood}, ${listing.city}`,
    hostSummary: `Speaks ${listing.hostLanguages.join(' and ')}`,
    hostBio: '',
    roomDescription: '',
    room: [{ icon: 'door', label: listing.roomSummary }],
    nearby: listing.keys.filter((key) => key.icon !== 'globe'),
    rules: [],
    gallery: [listing.photo],
    guestsHint:
      listing.maxGuests === 1
        ? 'This room is for one guest'
        : `Up to ${listing.maxGuests} guests in this room`,
    mapCaption: `${listing.neighbourhood}, ${listing.city}. Masjid ${listing.masjidMinutes} min.`,
  };
}

export type QuickFilter =
  'womenOnly' | 'free' | 'paid' | 'masjid' | 'prayer' | 'halal' | 'arabic' | 'noPets' | 'instant';

const quickFilterTests: Record<QuickFilter, (listing: Listing) => boolean> = {
  womenOnly: (l) => l.homeType === 'women-only',
  free: (l) => l.price.amount === null,
  paid: (l) => l.price.amount !== null,
  masjid: (l) => l.masjidMinutes <= 10,
  prayer: (l) => l.prayerSpace,
  halal: (l) => l.halalKitchen,
  arabic: (l) => l.hostLanguages.includes('Arabic'),
  noPets: (l) => !l.pets,
  instant: (l) => l.instantBook,
};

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
export function stayCost(price: Price, checkIn: string, checkOut: string): StayCost | null {
  const nights = nightsBetween(checkIn, checkOut);
  if (nights === 0) return null;
  if (price.amount === null) return { label: `${nights} nights`, total: 'Free' };
  const perPeriod = { night: 1, week: 7, month: 30 }[price.period];
  const units = Math.max(1, Math.round(nights / perPeriod));
  const word = units === 1 ? price.period : `${price.period}s`;
  return {
    label: `${units} ${word} × ${formatMoney(price.amount, price.currency)}`,
    total: formatMoney(price.amount * units, price.currency),
  };
}

/** "12 Jan" or "12 January"; Arabic month names with Latin digits, as in the design. */
export function formatDayMonth(
  iso: string,
  locale: Locale = 'en',
  month: 'short' | 'long' = 'short',
): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month,
    timeZone: 'UTC',
  });
}
