'use server';

import type { BookingRequestInput } from '@/lib/booking-rules';
import { createBookingRequest, type CreateBookingRequestResult } from '../services/bookings';
import { getCurrentMember } from '../services/session';

/** Mock network delay, so the "sending" state can be seen. */
const MOCK_LATENCY_MS = 900;

/**
 * Sends a booking request for the signed-in member. Server Actions are public
 * endpoints, so the member is read on the server and every rule is checked again.
 */
export async function sendBookingRequest(
  input: BookingRequestInput,
): Promise<CreateBookingRequestResult> {
  await new Promise((resolve) => setTimeout(resolve, MOCK_LATENCY_MS));
  const member = await getCurrentMember();
  return createBookingRequest(member, input);
}
