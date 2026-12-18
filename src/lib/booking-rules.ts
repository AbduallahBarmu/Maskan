import type { Listing } from '@/types/listing';
import type { Member } from '@/types/member';
import { nightsBetween } from './listings';

/** A host has this long to accept, decline or ask a question before a request expires. */
export const HOST_ANSWER_WINDOW_HOURS = 24;

export interface BookingRequestInput {
  listingId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  message: string;
  shareWithContacts: boolean;
  acceptRules: boolean;
}

/** Why a field was refused. The form turns each code into a sentence in her language. */
export interface BookingRequestErrors {
  message?: 'required';
  rules?: 'required';
  dates?: 'order' | 'beforeAvailable';
  guests?: 'tooMany';
}

/**
 * Rules a booking request must meet. The form checks them before sending and the
 * server checks them again, because a request can be sent without the form.
 */
export function validateBookingRequest(
  input: BookingRequestInput,
  listing: Pick<Listing, 'availableFrom' | 'maxGuests'> & { instantBook?: boolean },
): BookingRequestErrors {
  const errors: BookingRequestErrors = {};
  // A request needs a message so the host can decide; an instant booking does not.
  if (!listing.instantBook && !input.message.trim()) errors.message = 'required';
  if (!input.acceptRules) errors.rules = 'required';
  if (nightsBetween(input.checkIn, input.checkOut) === 0) errors.dates = 'order';
  else if (input.checkIn < listing.availableFrom) errors.dates = 'beforeAvailable';
  if (input.guests < 1 || input.guests > listing.maxGuests) errors.guests = 'tooMany';
  return errors;
}

export function hasErrors(errors: BookingRequestErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Only verified women may send a request (Tier 2). */
export function canRequestToBook(member: Pick<Member, 'tier'>): boolean {
  return member.tier === 'verified' || member.tier === 'trusted';
}

/** A host who takes Trusted guests only (D-17) turns every other guest away, verified or not. */
export function meetsHostLimit(
  member: Pick<Member, 'tier'>,
  listing: { trustedGuestsOnly: boolean },
): boolean {
  return !listing.trustedGuestsOnly || member.tier === 'trusted';
}

/** When the host's time to answer runs out. */
export function answerDeadline(sentAt: Date): Date {
  return new Date(sentAt.getTime() + HOST_ANSWER_WINDOW_HOURS * 60 * 60 * 1000);
}

/** Booking references look like MSK-0427. */
export function bookingReference(n: number): string {
  return `MSK-${String(Math.abs(Math.trunc(n)) % 10_000).padStart(4, '0')}`;
}
