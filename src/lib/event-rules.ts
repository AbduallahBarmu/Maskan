import type { EventInput, MaskanEvent, Rsvp } from '@/types/event';
import { addDays, localDay, REMINDER_HOUR, zonedTime } from './stay-rules';

/** This many no-shows and she cannot say she is coming to new events. */
export const NO_SHOW_LIMIT = 3;
export const EVENT_MAX_CAPACITY = 200;

export type EventErrors = Partial<
  Record<
    | 'title'
    | 'date'
    | 'startTime'
    | 'area'
    | 'meetingPoint'
    | 'capacity'
    | 'price'
    | 'venue'
    | 'pictures',
    'required' | 'past' | 'range' | 'belowGoing'
  >
>;

export function validateEvent(input: EventInput, today: string): EventErrors {
  const errors: EventErrors = {};
  if (!input.title.trim()) errors.title = 'required';
  if (!input.date) errors.date = 'required';
  else if (input.date <= today) errors.date = 'past';
  if (!/^\d{2}:\d{2}$/.test(input.startTime)) errors.startTime = 'required';
  if (!input.area.trim()) errors.area = 'required';
  if (!input.meetingPoint.trim()) errors.meetingPoint = 'required';
  if (
    !Number.isInteger(input.capacity) ||
    input.capacity < 1 ||
    input.capacity > EVENT_MAX_CAPACITY
  ) {
    errors.capacity = 'range';
  }
  if (input.price !== null && !(input.price > 0)) errors.price = 'range';
  if (!input.venueConfirmed) errors.venue = 'required';
  return errors;
}

/**
 * The day-before reminder in an event's chat is due from 10:00 the day before, by the
 * city's clock, until the event day begins (on the day the event page takes over).
 */
export function eventReminderDue(
  event: MaskanEvent,
  rsvps: Rsvp[],
  now: Date,
  timeZone: string,
): boolean {
  if (!isRunning(event, rsvps)) return false;
  const from = zonedTime(addDays(event.date, -1), REMINDER_HOUR, timeZone);
  return now >= from && localDay(now, timeZone) < event.date;
}

/** Where the event's own picture is served from; with only one, it is used in both places. */
export function eventPicture(
  event: Pick<MaskanEvent, 'id' | 'cardImage' | 'bannerImage'>,
  place: 'card' | 'banner',
): string | undefined {
  const id =
    place === 'card'
      ? (event.cardImage ?? event.bannerImage)
      : (event.bannerImage ?? event.cardImage);
  return id && `/api/event-pictures/${event.id}/${id}`;
}

export function goingCount(rsvps: Rsvp[]): number {
  return rsvps.filter((r) => r.status === 'going').length;
}

export function placesLeft(event: MaskanEvent, rsvps: Rsvp[]): number {
  return Math.max(0, event.capacity - goingCount(rsvps));
}

/** Where a new "I am coming" lands. */
export function rsvpOutcome(event: MaskanEvent, rsvps: Rsvp[]): 'going' | 'requested' | 'waitlist' {
  if (placesLeft(event, rsvps) === 0) return 'waitlist';
  return event.approval ? 'requested' : 'going';
}

/** 1-based place in the waitlist, in the order women joined it. */
export function waitlistPosition(rsvps: Rsvp[], memberId: string): number | null {
  const queue = rsvps
    .filter((r) => r.status === 'waitlist')
    .sort((a, b) => a.at.localeCompare(b.at));
  const i = queue.findIndex((r) => r.memberId === memberId);
  return i < 0 ? null : i + 1;
}

/** The next woman on the waitlist, who gets a freed place. */
export function nextOnWaitlist(rsvps: Rsvp[]): Rsvp | undefined {
  return rsvps.filter((r) => r.status === 'waitlist').sort((a, b) => a.at.localeCompare(b.at))[0];
}

export function canRsvp(noShows: number): boolean {
  return noShows < NO_SHOW_LIMIT;
}

/**
 * Until a moderator approves it, an event is only for its organizer and the women who had
 * already answered. Once refused, of those only the ones who were going still see it.
 */
export function maySeeEvent(event: MaskanEvent, memberId: string, rsvps: Rsvp[]): boolean {
  if (event.organizerId === memberId) return true;
  const mine = rsvps.find((r) => r.memberId === memberId)?.status;
  if (event.state === 'rejected') return mine === 'going';
  if (event.state !== 'underReview') return true;
  return mine === 'going' || mine === 'requested' || mine === 'waitlist';
}

/** Going ahead: live, or sent back to review by an edit while women are already going. */
export function isRunning(event: MaskanEvent, rsvps: Rsvp[]): boolean {
  return event.state === 'live' || (event.state === 'underReview' && goingCount(rsvps) > 0);
}

/** Check-in opens on the day. */
export function canCheckIn(event: MaskanEvent, rsvps: Rsvp[], today: string): boolean {
  return isRunning(event, rsvps) && event.date <= today;
}

export interface EventFilters {
  week?: boolean;
  free?: boolean;
  arabic?: boolean;
  english?: boolean;
  walks?: boolean;
  study?: boolean;
}

export const EVENT_FILTER_KEYS = ['week', 'free', 'arabic', 'english', 'walks', 'study'] as const;

/** Live, upcoming events that match every chosen filter. */
export function matchesEvent(event: MaskanEvent, filters: EventFilters, today: string): boolean {
  if (event.state !== 'live' || event.date < today) return false;
  if (filters.week && event.date > addDays(today, 6)) return false;
  if (filters.free && event.price !== null) return false;
  if (filters.arabic && !event.languages.includes('Arabic')) return false;
  if (filters.english && !event.languages.includes('English')) return false;
  if (filters.walks && event.category !== 'walk') return false;
  if (filters.study && event.category !== 'study') return false;
  return true;
}
