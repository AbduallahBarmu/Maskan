import 'server-only';
import {
  answerDeadline,
  bookingReference,
  canRequestToBook,
  hasErrors,
  validateBookingRequest,
  type BookingRequestErrors,
  type BookingRequestInput,
} from '@/lib/booking-rules';
import type { Member } from '@/types/member';
import { getListing } from './listings';

export interface BookingRequestReceipt {
  /** Booking reference, MSK-#### */
  reference: string;
  /** When the host's 24 hours to answer run out, ISO timestamp. */
  expiresAt: string;
}

export type CreateBookingRequestResult =
  | { ok: true; receipt: BookingRequestReceipt }
  | { ok: false; reason: 'notVerified' | 'notFound' }
  | { ok: false; reason: 'invalid'; errors: BookingRequestErrors };

/**
 * Creates a booking request. A request is not a payment: nothing is charged,
 * and Maskan never takes money. Mock until Phase 4, when it writes to the database
 * and starts the 24-hour clock.
 */
export async function createBookingRequest(
  member: Member,
  input: BookingRequestInput,
): Promise<CreateBookingRequestResult> {
  if (!canRequestToBook(member)) return { ok: false, reason: 'notVerified' };
  const listing = await getListing(input.listingId);
  if (!listing) return { ok: false, reason: 'notFound' };
  const errors = validateBookingRequest(input, listing);
  if (hasErrors(errors)) return { ok: false, reason: 'invalid', errors };

  const sentAt = new Date();
  return {
    ok: true,
    receipt: {
      reference: bookingReference(Math.random() * 10_000),
      expiresAt: answerDeadline(sentAt).toISOString(),
    },
  };
}
