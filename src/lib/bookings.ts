export interface BookingRequestInput {
  listingId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  message: string;
  shareWithContacts: boolean;
}

export interface BookingRequestReceipt {
  /** Booking reference, MSK-#### */
  reference: string;
  /** When the host's 24 hours to answer run out, ISO timestamp. */
  expiresAt: string;
}

const HOST_ANSWER_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Mock of the request endpoint. A request is not a payment: nothing is charged,
 * and Maskan never takes money.
 */
export async function sendBookingRequest(
  input: BookingRequestInput,
): Promise<BookingRequestReceipt> {
  await new Promise((resolve) => setTimeout(resolve, 900));
  if (!input.message.trim()) throw new Error('A message is required');
  const number = Math.floor(Math.random() * 10_000)
    .toString()
    .padStart(4, '0');
  return {
    reference: `MSK-${number}`,
    expiresAt: new Date(Date.now() + HOST_ANSWER_WINDOW_MS).toISOString(),
  };
}
