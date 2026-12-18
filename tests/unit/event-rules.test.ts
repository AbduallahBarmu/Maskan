import { describe, expect, it } from 'vitest';
import {
  canCheckIn,
  canRsvp,
  eventReminderDue,
  matchesEvent,
  needsReview,
  nextOnWaitlist,
  placesLeft,
  rsvpOutcome,
  validateEvent,
  waitlistPosition,
} from '@/lib/event-rules';
import { addDays } from '@/lib/stay-rules';
import type { EventInput, MaskanEvent, Rsvp } from '@/types/event';

const today = '2026-12-16';

const event = (over: Partial<MaskanEvent> = {}): MaskanEvent => ({
  id: 'e',
  organizerId: 'org',
  title: 'Walk',
  description: '',
  city: 'Istanbul',
  area: 'Balat',
  meetingPoint: 'Gate',
  date: addDays(today, 3),
  startTime: '11:00',
  languages: ['Arabic', 'English'],
  category: 'walk',
  capacity: 2,
  price: null,
  approval: false,
  state: 'live',
  createdAt: '',
  ...over,
});

const rsvp = (memberId: string, status: Rsvp['status'], at = '2026-12-01T00:00:00Z'): Rsvp => ({
  eventId: 'e',
  memberId,
  status,
  at,
});

const input = (over: Partial<EventInput> = {}): EventInput => ({
  title: 'Walk',
  date: addDays(today, 3),
  startTime: '11:00',
  area: 'Balat',
  meetingPoint: 'Gate',
  capacity: 10,
  price: null,
  approval: false,
  description: '',
  category: 'walk',
  languages: ['Arabic'],
  venueConfirmed: true,
  ...over,
});

describe('validateEvent', () => {
  it('accepts a full event', () => {
    expect(validateEvent(input(), today)).toEqual({});
  });

  it('needs a date after today, a number of places and a women-only venue', () => {
    expect(validateEvent(input({ date: today }), today).date).toBe('past');
    expect(validateEvent(input({ capacity: NaN }), today).capacity).toBe('range');
    expect(validateEvent(input({ capacity: 201 }), today).capacity).toBe('range');
    expect(validateEvent(input({ price: 0 }), today).price).toBe('range');
    expect(validateEvent(input({ venueConfirmed: false }), today).venue).toBe('required');
  });
});

describe('RSVP', () => {
  it('goes, asks or waits depending on places and approval', () => {
    expect(rsvpOutcome(event(), [])).toBe('going');
    expect(rsvpOutcome(event({ approval: true }), [])).toBe('requested');
    const full = [rsvp('a', 'going'), rsvp('b', 'going')];
    expect(placesLeft(event(), full)).toBe(0);
    expect(rsvpOutcome(event(), full)).toBe('waitlist');
  });

  it('keeps the waitlist in the order women joined', () => {
    const list = [
      rsvp('late', 'waitlist', '2026-12-03T00:00:00Z'),
      rsvp('early', 'waitlist', '2026-12-02T00:00:00Z'),
    ];
    expect(waitlistPosition(list, 'early')).toBe(1);
    expect(waitlistPosition(list, 'late')).toBe(2);
    expect(waitlistPosition(list, 'none')).toBeNull();
    expect(nextOnWaitlist(list)?.memberId).toBe('early');
  });

  it('stops RSVPs after 3 no-shows', () => {
    expect(canRsvp(2)).toBe(true);
    expect(canRsvp(3)).toBe(false);
  });
});

describe('organizers', () => {
  it('reviews her first 2 events', () => {
    expect(needsReview(0)).toBe(true);
    expect(needsReview(1)).toBe(true);
    expect(needsReview(2)).toBe(false);
  });

  it('opens check-in on the day of a live event', () => {
    expect(canCheckIn(event({ date: today }), today)).toBe(true);
    expect(canCheckIn(event(), today)).toBe(false);
    expect(canCheckIn(event({ date: today, state: 'cancelled' }), today)).toBe(false);
  });
});

describe('matchesEvent', () => {
  it('applies every chosen filter', () => {
    expect(
      matchesEvent(event(), { week: true, free: true, arabic: true, walks: true }, today),
    ).toBe(true);
    expect(matchesEvent(event({ date: addDays(today, 8) }), { week: true }, today)).toBe(false);
    expect(matchesEvent(event({ price: 250 }), { free: true }, today)).toBe(false);
    expect(matchesEvent(event({ languages: ['Turkish'] }), { english: true }, today)).toBe(false);
    expect(matchesEvent(event(), { study: true }, today)).toBe(false);
  });

  it('lists only live, upcoming events', () => {
    expect(matchesEvent(event({ state: 'underReview' }), {}, today)).toBe(false);
    expect(matchesEvent(event({ date: addDays(today, -1) }), {}, today)).toBe(false);
  });
});

describe('the day-before event reminder', () => {
  const tz = 'Europe/Istanbul';
  const live = event({ date: '2027-02-10', state: 'live' });
  it('is due from 10:00 the day before, by the city clock, until the day begins', () => {
    expect(eventReminderDue(live, new Date('2027-02-09T06:59:00Z'), tz)).toBe(false);
    expect(eventReminderDue(live, new Date('2027-02-09T07:00:00Z'), tz)).toBe(true);
    expect(eventReminderDue(live, new Date('2027-02-09T20:59:00Z'), tz)).toBe(true);
    expect(eventReminderDue(live, new Date('2027-02-09T21:00:00Z'), tz)).toBe(false);
  });
  it('is never due for an event that is not live', () => {
    const at = new Date('2027-02-09T12:00:00Z');
    for (const state of ['underReview', 'cancelled', 'rejected', 'finished'] as const) {
      expect(eventReminderDue({ ...live, state }, at, tz)).toBe(false);
    }
  });
});
