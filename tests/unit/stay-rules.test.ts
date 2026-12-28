import { describe, expect, it } from 'vitest';
import {
  arrivalPhase,
  canCancel,
  currentStatus,
  firstFreeDates,
  freeCancellationUntil,
  groupStays,
  hoursLeft,
  isInFreeWindow,
  nextFreeDates,
  overlaps,
} from '@/lib/stay-rules';
import type { Stay } from '@/types/stay';

const now = new Date('2026-12-15T10:00:00Z');

const stay = (over: Partial<Stay> = {}): Stay => ({
  id: 's',
  reference: 'MSK-0001',
  listingId: 'l',
  guestId: 'g',
  checkIn: '2027-01-12',
  checkOut: '2027-03-12',
  guests: 1,
  message: 'Salam',
  status: 'requested',
  instant: false,
  sentAt: '2026-12-15T04:00:00Z',
  expiresAt: '2026-12-16T04:00:00Z',
  shareWithContacts: false,
  ...over,
});

describe('currentStatus', () => {
  it('keeps a request waiting before its clock runs out', () => {
    expect(currentStatus(stay(), now)).toBe('requested');
    expect(hoursLeft(stay(), now)).toBe(18);
  });

  it('expires a request nobody answered in time', () => {
    expect(currentStatus(stay({ expiresAt: '2026-12-15T09:59:59Z' }), now)).toBe('expired');
    expect(
      currentStatus(stay({ status: 'question', expiresAt: '2026-12-15T09:00:00Z' }), now),
    ).toBe('expired');
  });

  it('completes a confirmed stay once she has checked out', () => {
    const past = stay({ status: 'confirmed', checkIn: '2026-12-01', checkOut: '2026-12-15' });
    expect(currentStatus(past, now)).toBe('completed');
  });
});

describe('cancellation', () => {
  it('works out the last free day per policy', () => {
    expect(freeCancellationUntil('2027-01-12', 'moderate')).toBe('2027-01-07');
    expect(freeCancellationUntil('2027-01-12', 'flexible')).toBe('2027-01-11');
    expect(freeCancellationUntil('2027-01-12', 'strict')).toBe('2026-12-29');
  });

  it('knows when she is inside the free window', () => {
    expect(isInFreeWindow('2027-01-12', 'moderate', now)).toBe(true);
    expect(isInFreeWindow('2026-12-20', 'moderate', now)).toBe(true); // the last free day is today
    expect(isInFreeWindow('2026-12-19', 'moderate', now)).toBe(false);
  });

  it('lets her cancel a confirmed stay only before check in', () => {
    expect(canCancel(stay({ status: 'confirmed' }), now)).toBe(true);
    expect(canCancel(stay(), now)).toBe(false);
    expect(
      canCancel(stay({ status: 'confirmed', checkIn: '2026-12-15', checkOut: '2026-12-18' }), now),
    ).toBe(false);
  });
});

describe('arrivalPhase', () => {
  const confirmed = (checkIn: string, over: Partial<Stay> = {}) =>
    stay({ status: 'confirmed', checkIn, checkOut: '2026-12-30', ...over });

  it('reminds her the day before, and on arrival day', () => {
    expect(arrivalPhase(confirmed('2026-12-16'), now)).toBe('dayBefore');
    expect(arrivalPhase(confirmed('2026-12-15'), now)).toBe('arrivalDay');
    expect(arrivalPhase(confirmed('2026-12-20'), now)).toBeNull();
  });

  it('stops once she taps I have arrived', () => {
    expect(arrivalPhase(confirmed('2026-12-15', { arrivedAt: now.toISOString() }), now)).toBe(
      'arrived',
    );
  });
});

describe('dates', () => {
  it('lets a new guest check in on the day the last one leaves', () => {
    const a = { checkIn: '2027-04-02', checkOut: '2027-04-04' };
    expect(overlaps(a, { checkIn: '2027-04-04', checkOut: '2027-04-06' })).toBe(false);
    expect(overlaps(a, { checkIn: '2027-04-03', checkOut: '2027-04-05' })).toBe(true);
  });

  it('finds the next free dates of the same length', () => {
    const taken = [
      { checkIn: '2027-04-02', checkOut: '2027-04-04' },
      { checkIn: '2027-04-05', checkOut: '2027-04-07' },
    ];
    expect(nextFreeDates({ checkIn: '2027-04-02', checkOut: '2027-04-04' }, taken)).toEqual({
      checkIn: '2027-04-07',
      checkOut: '2027-04-09',
    });
  });

  it('starts a booking on the first two free months, never in the past', () => {
    expect(firstFreeDates('2026-10-01', [], '2026-12-15')).toEqual({
      checkIn: '2026-12-15',
      checkOut: '2027-02-15',
    });
    const taken = [{ checkIn: '2027-01-22', checkOut: '2027-03-22' }];
    expect(firstFreeDates('2027-01-22', taken, '2026-12-15').checkIn).toBe('2027-03-22');
  });
});

it('groups coming-up stays soonest first and past stays newest first', () => {
  const items = [
    { stay: stay({ id: 'a', checkIn: '2027-03-01' }), status: 'requested' as const },
    { stay: stay({ id: 'b', checkIn: '2027-01-12' }), status: 'confirmed' as const },
    { stay: stay({ id: 'c', checkIn: '2026-10-01' }), status: 'declined' as const },
    { stay: stay({ id: 'd', checkIn: '2026-11-02' }), status: 'completed' as const },
  ];
  const { upcoming, past } = groupStays(items);
  expect(upcoming.map((i) => i.stay.id)).toEqual(['b', 'a']);
  expect(past.map((i) => i.stay.id)).toEqual(['d', 'c']);
});
