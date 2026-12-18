import { describe, expect, it } from 'vitest';
import {
  answerDeadline,
  bookingReference,
  canRequestToBook,
  meetsHostLimit,
  hasErrors,
  validateBookingRequest,
  type BookingRequestInput,
} from '@/lib/booking-rules';

const listing = { availableFrom: '2027-01-12', maxGuests: 1 };

const valid: BookingRequestInput = {
  listingId: 'room-near-university',
  checkIn: '2027-01-12',
  checkOut: '2027-03-12',
  guests: 1,
  message: 'Salam, I am starting a Turkish course in January.',
  shareWithContacts: false,
  acceptRules: true,
};

describe('validateBookingRequest', () => {
  it('accepts a complete request', () => {
    expect(validateBookingRequest(valid, listing)).toEqual({});
    expect(hasErrors(validateBookingRequest(valid, listing))).toBe(false);
  });

  it('needs a message that is more than spaces', () => {
    expect(validateBookingRequest({ ...valid, message: '   ' }, listing)).toEqual({
      message: 'required',
    });
  });

  it('needs the house rules and cancellation policy accepted', () => {
    expect(validateBookingRequest({ ...valid, acceptRules: false }, listing).rules).toBe(
      'required',
    );
  });

  it('refuses check out on or before check in', () => {
    expect(validateBookingRequest({ ...valid, checkOut: valid.checkIn }, listing).dates).toBe(
      'order',
    );
    expect(validateBookingRequest({ ...valid, checkOut: '2027-01-01' }, listing).dates).toBe(
      'order',
    );
  });

  it('refuses check in before the room is free', () => {
    expect(validateBookingRequest({ ...valid, checkIn: '2027-01-05' }, listing).dates).toBe(
      'beforeAvailable',
    );
  });

  it('refuses more guests than the room takes', () => {
    expect(validateBookingRequest({ ...valid, guests: 2 }, listing).guests).toBe('tooMany');
    expect(validateBookingRequest({ ...valid, guests: 0 }, listing).guests).toBe('tooMany');
  });

  it('reports every problem at once', () => {
    const errors = validateBookingRequest(
      { ...valid, message: '', acceptRules: false, checkOut: valid.checkIn },
      listing,
    );
    expect(Object.keys(errors).sort()).toEqual(['dates', 'message', 'rules']);
  });
});

describe('meetsHostLimit', () => {
  it('lets anyone through unless the host takes Trusted guests only', () => {
    expect(meetsHostLimit({ tier: 'verified' }, { trustedGuestsOnly: false })).toBe(true);
    expect(meetsHostLimit({ tier: 'verified' }, { trustedGuestsOnly: true })).toBe(false);
    expect(meetsHostLimit({ tier: 'pending' }, { trustedGuestsOnly: true })).toBe(false);
    expect(meetsHostLimit({ tier: 'trusted' }, { trustedGuestsOnly: true })).toBe(true);
  });
});

describe('canRequestToBook', () => {
  it('lets only verified and trusted women send requests', () => {
    expect(canRequestToBook({ tier: 'pending' })).toBe(false);
    expect(canRequestToBook({ tier: 'verified' })).toBe(true);
    expect(canRequestToBook({ tier: 'trusted' })).toBe(true);
  });
});

describe('answerDeadline', () => {
  it('gives the host 24 hours', () => {
    const sent = new Date('2027-01-01T10:30:00Z');
    expect(answerDeadline(sent).toISOString()).toBe('2027-01-02T10:30:00.000Z');
  });
});

describe('bookingReference', () => {
  it('formats as MSK and four digits', () => {
    expect(bookingReference(7)).toBe('MSK-0007');
    expect(bookingReference(427.9)).toBe('MSK-0427');
    expect(bookingReference(12_345)).toBe('MSK-2345');
  });
});
