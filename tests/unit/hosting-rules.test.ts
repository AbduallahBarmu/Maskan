import { describe, expect, it } from 'vitest';
import {
  ADDRESS_STEP,
  LISTING_STEPS,
  canSubmit,
  emptyDraft,
  photosMissing,
  requestsClosedByAccepting,
  stepsComplete,
  validateStep,
} from '@/lib/hosting-rules';
import type { ListingDraft } from '@/types/hosting';
import type { Stay } from '@/types/stay';

const complete: ListingDraft = {
  ...emptyDraft(),
  roomType: 'private',
  bathroom: 'shared',
  womenOnly: 'full',
  title: 'Quiet room near the tram',
  description: 'A bright room.',
  photos: ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'],
  free: true,
  why: 'reward',
  cancellation: 'flexible',
  address: {
    city: 'Istanbul',
    country: 'Türkiye',
    neighbourhood: 'Fatih',
    street: 'Kirazlı Mescit Sokak 12, door 4',
  },
};

describe('validateStep', () => {
  it('asks for the room basics on step 1', () => {
    expect(validateStep(1, emptyDraft())).toEqual({
      roomType: 'required',
      bathroom: 'required',
      womenOnly: 'required',
      title: 'required',
      description: 'required',
    });
    expect(validateStep(1, { ...complete, title: 'x'.repeat(81) })).toEqual({ title: 'tooLong' });
  });

  it('needs at least 5 photos', () => {
    expect(validateStep(2, { ...complete, photos: ['1.jpg', '2.jpg', '3.jpg'] })).toEqual({
      photos: 'tooFew',
    });
    expect(photosMissing({ photos: ['1.jpg', '2.jpg', '3.jpg'] })).toBe(2);
  });

  it('needs a price when the stay is paid', () => {
    expect(validateStep(3, { ...complete, free: false })).toEqual({ price: 'required' });
    expect(validateStep(3, { ...complete, free: false, amount: 45 })).toEqual({});
  });

  it('keeps the longest stay at least the shortest', () => {
    expect(validateStep(4, { ...complete, minNights: 7, maxNights: 2 })).toEqual({
      nights: 'order',
    });
  });
});

it('counts finished steps in a row, and only sends a complete listing', () => {
  expect(stepsComplete(emptyDraft())).toBe(0);
  expect(stepsComplete({ ...complete, cancellation: undefined })).toBe(4);
  expect(stepsComplete({ ...complete, photos: [] })).toBe(1);
  expect(canSubmit(complete)).toBe(true);
  expect(canSubmit({ ...complete, photos: [] })).toBe(false);
  // Everything but the address: five steps done, and it cannot be sent yet.
  expect(stepsComplete({ ...complete, address: undefined })).toBe(5);
  expect(canSubmit({ ...complete, address: undefined })).toBe(false);
  expect(stepsComplete(complete)).toBe(6);
});

describe('the address step', () => {
  it('needs a Stays city, the neighbourhood and the street', () => {
    expect(validateStep(ADDRESS_STEP, emptyDraft())).toEqual({
      city: 'required',
      neighbourhood: 'required',
      street: 'required',
    });
    expect(validateStep(ADDRESS_STEP, complete)).toEqual({});
  });

  it('refuses a city Maskan has no stays in, and blank or overlong parts', () => {
    const address = complete.address!;
    expect(
      validateStep(ADDRESS_STEP, {
        ...complete,
        address: {
          ...address,
          city: 'Paris' as never,
          neighbourhood: '  ',
          street: 'x'.repeat(161),
        },
      }),
    ).toEqual({ city: 'required', neighbourhood: 'required', street: 'tooLong' });
  });

  it('is part of the last step, which checks everything', () => {
    expect(validateStep(LISTING_STEPS, { ...complete, address: undefined })).toMatchObject({
      city: 'required',
    });
  });
});

it('checks walking minutes are whole minutes from 0 to 120', () => {
  expect(validateStep(5, { ...complete, masjidMinutes: 7.5, transportMinutes: 121 })).toEqual({
    masjidMinutes: 'range',
    transportMinutes: 'range',
  });
  expect(validateStep(5, { ...complete, masjidMinutes: 0, transportMinutes: 120 })).toEqual({});
});

it('closes other waiting requests for the same nights when one is accepted', () => {
  const stay = (id: string, checkIn: string, checkOut: string, over: Partial<Stay> = {}): Stay => ({
    id,
    reference: 'MSK-0001',
    listingId: 'room',
    guestId: 'g',
    checkIn,
    checkOut,
    guests: 1,
    message: '',
    status: 'requested',
    instant: false,
    sentAt: '',
    shareWithContacts: false,
    ...over,
  });
  const accepted = stay('a', '2027-04-01', '2027-04-10');
  const all = [
    accepted,
    stay('overlap', '2027-04-05', '2027-04-20'),
    stay('after', '2027-04-10', '2027-04-12'),
    stay('other-room', '2027-04-05', '2027-04-08', { listingId: 'other' }),
    stay('confirmed', '2027-04-02', '2027-04-03', { status: 'confirmed' }),
  ];
  expect(requestsClosedByAccepting(accepted, all).map((s) => s.id)).toEqual(['overlap']);
});
