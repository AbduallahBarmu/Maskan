import { describe, expect, it } from 'vitest';
import {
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
