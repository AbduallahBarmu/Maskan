import type { StayCity } from '@/lib/places';
import type { Currency, Listing, PricePeriod } from './listing';

/** Where a listing is between "Create listing" and guests finding it. */
export type ListingState =
  'draft' | 'underReview' | 'changesNeeded' | 'rejected' | 'live' | 'paused';

export type RoomType = 'private' | 'shared' | 'entire' | 'suite';
export type WomenOnly = 'full' | 'scheduled';
export type HostingReason = 'reward' | 'income' | 'both';
/** What a host can tick, in the editor's order. The database's `amenity` list is made from it. */
export const AMENITIES = [
  'prayerSpace',
  'halalKitchen',
  'wifi',
  'workspace',
  'washer',
  'noSmoking',
  'noAlcohol',
  'noPets',
  'separateBed',
  'femaleOnlyFloor',
  'familyFriendly',
] as const;
export type Amenity = (typeof AMENITIES)[number];

/**
 * Where the home is. Guests see the neighbourhood and city; the street only once she
 * accepts their stay. The country follows from the city.
 */
export interface ListingAddress {
  city: StayCity;
  country: string;
  neighbourhood: string;
  /** Street, building and door. */
  street: string;
}

/** What a host fills in over the seven steps. Everything is optional while it is a draft. */
export interface ListingDraft {
  roomType?: RoomType;
  bathroom?: 'private' | 'shared';
  womenOnly?: WomenOnly;
  title: string;
  description: string;
  /** Photo file names. The photos upload to storage in Phase 4. */
  photos: string[];
  free?: boolean;
  amount?: number;
  period: PricePeriod;
  currency: Currency;
  why?: HostingReason;
  /** ISO dates she closed. */
  closedDates: string[];
  minNights: number;
  maxNights: number;
  booking: 'request' | 'instant';
  whoMayAsk: 'verified' | 'trusted';
  amenities: Amenity[];
  quietHours: string;
  guestHours: string;
  whoLivesHere: string;
  pets: 'none' | 'cat' | 'dog';
  masjidMinutes?: number;
  transportMinutes?: number;
  cancellation?: Listing['cancellation'];
  address?: ListingAddress;
}

/** One of a host's listings, with its moderation state. */
export interface HostListing {
  id: string;
  hostId: string;
  state: ListingState;
  draft: ListingDraft;
  /** The public listing guests see, once it is live. */
  listingId?: string;
  /** Highest step she has completed, 0 to 7. */
  stepsDone: number;
  /** From the moderator. */
  fixes?: string[];
  rejectionReason?: string;
  /** The moderator who rejected it, so a different one answers an appeal. */
  rejectedBy?: string;
  /** ISO timestamp. */
  submittedAt?: string;
}
