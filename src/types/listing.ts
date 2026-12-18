import type { ListingStats } from '@/lib/member-stats';
import type { IconName } from '@/components/Icon';
import type { Amenity, RoomType } from './hosting';
import type { Locale } from '@/i18n/locales';

export type { Locale };

/** Who may be in the home during a stay. */
export type HomeType = 'women-only' | 'women-only-scheduled';

export type VerificationTier = 'pending' | 'verified' | 'trusted';

export type PricePeriod = 'night' | 'week' | 'month';

export type Currency = 'USD' | 'TRY' | 'EUR';

export interface Price {
  /** null means the stay is free (hosted for reward). */
  amount: number | null;
  currency: Currency;
  period: PricePeriod;
}

export interface Host {
  /** Her member profile, /members/[id]. */
  memberId: string;
  firstName: string;
  /** Her name as written in other languages, keyed by language. */
  names?: Partial<Record<Locale, string>>;
  photo?: string;
  tier: VerificationTier;
  /** ISO date of the last ID check, shown as "Checked 12 Nov". */
  checkedOn: string;
  /** Her own choice in her profile. */
  wearsHijab: boolean;
  /** Stays she has hosted to the end. */
  completedStays: number;
}

export interface Feature {
  icon: IconName;
  label: string;
}

export interface Photo {
  src: string;
  alt: string;
}

/** Copy that is shown on the listing page, per language. */
export interface ListingDetailsCopy {
  title: string;
  area: string;
  hostSummary: string;
  hostBio: string;
  roomDescription: string;
  room: Feature[];
  nearby: Feature[];
  rules: Feature[];
  gallery: Photo[];
  shortStayNote?: string;
  guestsHint: string;
  mapCaption: string;
}

/** The parts of a public listing that are written copy rather than columns. */
export interface ListingPresentation {
  keys: Feature[];
  hostLanguages: Listing['hostLanguages'];
  mapArea: Listing['mapArea'];
  hostNames?: Host['names'];
  details?: Listing['details'];
}

export interface Listing {
  id: string;
  title: string;
  city: string;
  neighbourhood: string;
  /** e.g. "Private room · shared bathroom" */
  roomSummary: string;
  /** From the host's room-type answer; missing for listings published before it was kept. */
  stayType?: RoomType;
  homeType: HomeType;
  instantBook: boolean;
  /** The host takes Trusted guests only (D-17), for requests and instant book alike. */
  trustedGuestsOnly: boolean;
  price: Price;
  host: Host;
  photo: Photo;
  /** Every approved photo in order, at the listing page's size; the first is the cover. */
  gallery?: Photo[];
  /** Real numbers for cards and the listing page, added by the page that shows it. */
  stats?: ListingStats;
  /** Short facts on a search result card. */
  keys: Feature[];
  hostLanguages: Array<'Arabic' | 'English' | 'Turkish' | 'French'>;
  /** Walk to the nearest masjid, in minutes; none if not given. */
  masjidMinutes?: number;
  /** Walk to the nearest metro, tram, Marmaray or funicular stop, in minutes; none if not given. */
  transportMinutes?: number;
  prayerSpace: boolean;
  halalKitchen: boolean;
  pets: boolean;
  /** What the host ticked in the editor, e.g. WiFi or a separate bed. */
  amenities: Amenity[];
  /** The longest stay she allows, in nights. */
  maxNights: number;
  /** Approximate area on the search map, in percent of its width and height. */
  mapArea: { x: number; y: number };
  availableFrom: string;
  maxGuests: number;
  cancellation: 'flexible' | 'moderate' | 'strict';
  details?: Partial<Record<Locale, ListingDetailsCopy>>;
}
