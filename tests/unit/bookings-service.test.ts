import { describe, expect, it } from 'vitest';
import type { BookingRequestInput } from '@/lib/booking-rules';
import { members } from '@/server/mock/members';
import { createBookingRequest } from '@/server/services/bookings';

const layla = members[0];

const input: BookingRequestInput = {
  listingId: 'room-near-university',
  checkIn: '2027-01-12',
  checkOut: '2027-03-12',
  guests: 1,
  message: 'Salam!',
  shareWithContacts: true,
  acceptRules: true,
};

describe('createBookingRequest', () => {
  it('returns a reference and a 24-hour deadline', async () => {
    const before = Date.now();
    const result = await createBookingRequest(layla, input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.receipt.reference).toMatch(/^MSK-\d{4}$/);
    const hours = (Date.parse(result.receipt.expiresAt) - before) / 3_600_000;
    expect(hours).toBeGreaterThanOrEqual(23.99);
    expect(hours).toBeLessThanOrEqual(24.01);
  });

  it('refuses a member who is not verified yet', async () => {
    expect(await createBookingRequest({ ...layla, tier: 'pending' }, input)).toEqual({
      ok: false,
      reason: 'notVerified',
    });
  });

  it('refuses a listing that does not exist', async () => {
    expect(await createBookingRequest(layla, { ...input, listingId: 'nope' })).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });

  it('checks the rules again on the server', async () => {
    expect(await createBookingRequest(layla, { ...input, message: '' })).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { message: 'required' },
    });
  });
});
