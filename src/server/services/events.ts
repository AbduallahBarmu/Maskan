import 'server-only';
import { canRequestToBook } from '@/lib/booking-rules';
import {
  canCheckIn,
  canRsvp,
  goingCount,
  matchesEvent,
  needsReview,
  nextOnWaitlist,
  placesLeft,
  rsvpOutcome,
  validateEvent,
  waitlistPosition,
  type EventErrors,
  type EventFilters,
} from '@/lib/event-rules';
import { isoDay } from '@/lib/stay-rules';
import type { EventInput, MaskanEvent, Rsvp } from '@/types/event';
import type { Member, PublicProfile } from '@/types/member';
import { events, eventsHeldBefore, noShows, rsvps } from '../mock/events';
import { joinGroupThread, leaveGroupThread, postToGroup } from '../mock/messages';
import { getPublicProfile } from './members';
import { hiddenAmong } from './admin/visibility';

/**
 * Events service. In Phase 6 events and RSVPs live in PostgreSQL, and reminders and
 * changes go out by email and SMS; these functions keep the same shape.
 */

export interface AttendeeView {
  rsvp: Rsvp;
  profile: PublicProfile;
}

export interface EventView {
  event: MaskanEvent;
  organizer: PublicProfile;
  eventsHeld: number;
  isOrganizer: boolean;
  mine?: Rsvp;
  going: number;
  placesLeft: number;
  waitlistPosition: number | null;
  /** The exact meeting point, only for women going and the organizer. */
  meetingPoint?: string;
  threadId?: string;
  /** Organizer only. */
  attendees?: AttendeeView[];
  requests?: AttendeeView[];
  canCheckIn: boolean;
  /** She has too many no-shows to say she is coming. */
  limited: boolean;
}

function eventRsvps(eventId: string): Rsvp[] {
  return rsvps.filter((r) => r.eventId === eventId);
}

function held(organizerId: string): number {
  return (
    (eventsHeldBefore[organizerId] ?? 0) +
    events.filter((e) => e.organizerId === organizerId && e.state === 'finished').length
  );
}

function threadFor(event: MaskanEvent): string {
  const going = eventRsvps(event.id)
    .filter((r) => r.status === 'going')
    .map((r) => r.memberId);
  return joinGroupThread('event', event.id, event.title, [event.organizerId, ...going]);
}

async function withProfiles(list: Rsvp[], now: Date): Promise<AttendeeView[]> {
  const out: AttendeeView[] = [];
  for (const rsvp of list) {
    const profile = await getPublicProfile(rsvp.memberId, now);
    if (profile) out.push({ rsvp, profile });
  }
  return out;
}

async function view(event: MaskanEvent, viewerId: string, now: Date): Promise<EventView | null> {
  const organizer = await getPublicProfile(event.organizerId, now);
  if (!organizer) return null;
  const list = eventRsvps(event.id);
  const mine = list.find((r) => r.memberId === viewerId);
  const isOrganizer = event.organizerId === viewerId;
  const isGoing = mine?.status === 'going';
  return {
    event,
    organizer,
    eventsHeld: held(event.organizerId),
    isOrganizer,
    mine,
    going: goingCount(list),
    placesLeft: placesLeft(event, list),
    waitlistPosition: waitlistPosition(list, viewerId),
    meetingPoint: isGoing || isOrganizer ? event.meetingPoint : undefined,
    threadId:
      (isGoing || isOrganizer) && event.state !== 'underReview' ? threadFor(event) : undefined,
    attendees: isOrganizer
      ? await withProfiles(
          list.filter((r) => r.status === 'going'),
          now,
        )
      : undefined,
    requests: isOrganizer
      ? await withProfiles(
          list.filter((r) => r.status === 'requested'),
          now,
        )
      : undefined,
    canCheckIn: isOrganizer && canCheckIn(event, isoDay(now)),
    limited: !canRsvp(noShows[viewerId] ?? 0),
  };
}

export async function getEvents(
  viewerId: string,
  filters: EventFilters,
  now: Date,
): Promise<EventView[]> {
  const today = isoDay(now);
  const gone = await hiddenAmong(events.map((e) => e.organizerId));
  const found = events
    .filter((e) => matchesEvent(e, filters, today) && !gone.has(e.organizerId))
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  const views = await Promise.all(found.map((e) => view(e, viewerId, now)));
  return views.filter((v): v is EventView => v !== null);
}

/**
 * Her events for her account: ones she organizes that are not over, and upcoming
 * ones she is going to, waiting for, or asked to join. Soonest first.
 */
export async function getJoinedEvents(viewerId: string, now: Date): Promise<EventView[]> {
  const today = isoDay(now);
  const open = (r: Rsvp) =>
    r.status === 'going' || r.status === 'waitlist' || r.status === 'requested';
  const found = events
    .filter((e) =>
      e.organizerId === viewerId
        ? e.state !== 'finished' && e.state !== 'cancelled'
        : e.state === 'live' &&
          e.date >= today &&
          eventRsvps(e.id).some((r) => r.memberId === viewerId && open(r)),
    )
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  const views = await Promise.all(found.map((e) => view(e, viewerId, now)));
  return views.filter((v): v is EventView => v !== null);
}

export async function getEvent(viewerId: string, id: string, now: Date): Promise<EventView | null> {
  const event = events.find((e) => e.id === id);
  if (!event) return null;
  // Events in review or refused are only for their organizer.
  if (
    (event.state === 'underReview' || event.state === 'rejected') &&
    event.organizerId !== viewerId
  ) {
    return null;
  }
  return view(event, viewerId, now);
}

export type RsvpResult =
  | { ok: true; status: 'going' | 'requested' | 'waitlist' }
  | { ok: false; reason: 'notFound' | 'notVerified' | 'notAllowed' | 'limited' };

/** "I am coming": going, a request to the organizer, or the waitlist when full. */
export async function rsvp(member: Member, id: string, now: Date): Promise<RsvpResult> {
  const event = events.find((e) => e.id === id);
  if (!event || event.state !== 'live' || event.date < isoDay(now))
    return { ok: false, reason: 'notFound' };
  if (!canRequestToBook(member)) return { ok: false, reason: 'notVerified' };
  if (event.organizerId === member.id) return { ok: false, reason: 'notAllowed' };
  if (!canRsvp(noShows[member.id] ?? 0)) return { ok: false, reason: 'limited' };
  const list = eventRsvps(id);
  const existing = list.find((r) => r.memberId === member.id);
  if (existing && existing.status !== 'cancelled') return { ok: false, reason: 'notAllowed' };
  const status = rsvpOutcome(event, list);
  const entry: Rsvp = { eventId: id, memberId: member.id, status, at: now.toISOString() };
  if (existing) Object.assign(existing, entry);
  else rsvps.push(entry);
  if (status === 'going') threadFor(event);
  return { ok: true, status };
}

export type EventChange = { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' };

/** Moves the first woman on the waitlist into a freed place. */
function fillFromWaitlist(event: MaskanEvent, now: Date) {
  const list = eventRsvps(event.id);
  if (placesLeft(event, list) === 0) return;
  const next = nextOnWaitlist(list);
  if (!next) return;
  // TODO(Phase 6): offer the place for 12 hours by SMS before giving it away.
  next.status = event.approval ? 'requested' : 'going';
  next.at = now.toISOString();
  if (next.status === 'going') threadFor(event);
}

/** "I cannot come" or "Leave waitlist": her place goes to the next woman. */
export async function cancelRsvp(memberId: string, id: string, now: Date): Promise<EventChange> {
  const event = events.find((e) => e.id === id);
  const mine = eventRsvps(id).find((r) => r.memberId === memberId && r.status !== 'cancelled');
  if (!event || !mine) return { ok: false, reason: 'notFound' };
  if (mine.status === 'declined') return { ok: false, reason: 'notAllowed' };
  mine.status = 'cancelled';
  mine.at = now.toISOString();
  leaveGroupThread('event', id, memberId);
  fillFromWaitlist(event, now);
  return { ok: true };
}

/** The organizer approves or refuses a request on an approval event. */
export async function answerRsvp(
  organizerId: string,
  id: string,
  memberId: string,
  answer: 'accept' | 'decline',
  now: Date,
): Promise<EventChange> {
  const event = events.find((e) => e.id === id);
  const request = eventRsvps(id).find((r) => r.memberId === memberId && r.status === 'requested');
  if (!event || !request) return { ok: false, reason: 'notFound' };
  if (event.organizerId !== organizerId) return { ok: false, reason: 'notAllowed' };
  if (answer === 'decline') {
    request.status = 'declined';
    return { ok: true };
  }
  request.status = placesLeft(event, eventRsvps(id)) > 0 ? 'going' : 'waitlist';
  request.at = now.toISOString();
  if (request.status === 'going') threadFor(event);
  return { ok: true };
}

/** Whether her next event waits for a moderator: true for her first 2. */
export async function nextEventReviewed(memberId: string): Promise<boolean> {
  return needsReview(held(memberId));
}

export type CreateResult =
  | { ok: true; id: string; state: 'underReview' | 'live' }
  | { ok: false; reason: 'notVerified' }
  | { ok: false; reason: 'invalid'; errors: EventErrors };

/** Keeps ids unique when two are made in the same millisecond. */
let created = 0;

/** Her first 2 events wait for a moderator; later ones go live at once. */
export async function createEvent(
  member: Member,
  input: EventInput,
  now: Date,
): Promise<CreateResult> {
  if (!canRequestToBook(member)) return { ok: false, reason: 'notVerified' };
  const errors = validateEvent(input, isoDay(now));
  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
  const state = needsReview(held(member.id)) ? 'underReview' : 'live';
  const id = `event-${now.getTime().toString(36)}-${++created}`;
  events.push({
    id,
    organizerId: member.id,
    title: input.title.trim(),
    description: input.description.trim(),
    city: member.city,
    area: input.area.trim(),
    meetingPoint: input.meetingPoint.trim(),
    date: input.date,
    startTime: input.startTime,
    languages: input.languages,
    category: input.category,
    capacity: input.capacity,
    price: input.price,
    approval: input.approval,
    state,
    createdAt: now.toISOString(),
  });
  return { ok: true, id, state };
}

/** Everyone going is told; in Phase 6 by email and SMS too. */
/** Her event as the form shows it, if she organizes it and it has not happened. */
export async function getEventToEdit(organizerId: string, id: string): Promise<EventInput | null> {
  const e = events.find((x) => x.id === id);
  if (!e || e.organizerId !== organizerId || (e.state !== 'live' && e.state !== 'underReview')) {
    return null;
  }
  return {
    title: e.title,
    date: e.date,
    startTime: e.startTime,
    area: e.area,
    meetingPoint: e.meetingPoint,
    capacity: e.capacity,
    price: e.price,
    approval: e.approval,
    description: e.description,
    category: e.category,
    languages: [...e.languages],
    // She confirmed it when she created the event.
    venueConfirmed: true,
  };
}

export type EditEventResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'notAllowed' }
  | { ok: false; reason: 'invalid'; errors: EventErrors };

/**
 * The organizer changes her event before it happens. A new date, time or meeting point
 * asks every woman going whether she still comes, and the group is told in its chat.
 */
export async function editEvent(
  organizerId: string,
  id: string,
  input: EventInput,
  now: Date,
): Promise<EditEventResult> {
  const event = events.find((e) => e.id === id);
  if (!event) return { ok: false, reason: 'notFound' };
  if (
    event.organizerId !== organizerId ||
    (event.state !== 'live' && event.state !== 'underReview')
  ) {
    return { ok: false, reason: 'notAllowed' };
  }
  const errors = validateEvent(input, isoDay(now));
  const list = eventRsvps(id);
  if (input.capacity < goingCount(list)) errors.capacity = 'belowGoing';
  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
  const moved =
    input.date !== event.date ||
    input.startTime !== event.startTime ||
    input.meetingPoint.trim() !== event.meetingPoint;
  Object.assign(event, {
    title: input.title.trim(),
    description: input.description.trim(),
    area: input.area.trim(),
    meetingPoint: input.meetingPoint.trim(),
    date: input.date,
    startTime: input.startTime,
    languages: input.languages,
    category: input.category,
    capacity: input.capacity,
    price: input.price,
    approval: input.approval,
  });
  if (moved && event.state === 'live') {
    for (const r of list) if (r.status === 'going') r.askStillComing = true;
    postToGroup(
      'event',
      id,
      organizerId,
      `The time or place changed: ${input.date} at ${input.startTime}. Please confirm you still come.`,
      now,
    );
  }
  // More places may let women on the waitlist in.
  while (placesLeft(event, list) > 0 && list.some((r) => r.status === 'waitlist')) {
    const before = list.filter((r) => r.status === 'waitlist').length;
    fillFromWaitlist(event, now);
    if (list.filter((r) => r.status === 'waitlist').length === before) break;
  }
  return { ok: true };
}

/** "Yes, I am still coming", after the organizer changed the time or place. */
export async function confirmStillComing(memberId: string, id: string): Promise<EventChange> {
  const entry = eventRsvps(id).find((r) => r.memberId === memberId && r.status === 'going');
  if (!entry) return { ok: false, reason: 'notFound' };
  entry.askStillComing = false;
  return { ok: true };
}

export async function cancelEvent(
  organizerId: string,
  id: string,
  now: Date,
): Promise<EventChange> {
  const event = events.find((e) => e.id === id);
  if (!event) return { ok: false, reason: 'notFound' };
  if (
    event.organizerId !== organizerId ||
    (event.state !== 'live' && event.state !== 'underReview')
  ) {
    return { ok: false, reason: 'notAllowed' };
  }
  event.state = 'cancelled';
  postToGroup('event', id, organizerId, 'I am sorry, I had to cancel this event.', now);
  return { ok: true };
}

export async function checkIn(
  organizerId: string,
  id: string,
  memberId: string,
  arrived: boolean,
  now: Date,
): Promise<EventChange> {
  const event = events.find((e) => e.id === id);
  const entry = eventRsvps(id).find((r) => r.memberId === memberId && r.status === 'going');
  if (!event || !entry) return { ok: false, reason: 'notFound' };
  if (event.organizerId !== organizerId || !canCheckIn(event, isoDay(now))) {
    return { ok: false, reason: 'notAllowed' };
  }
  entry.checkedIn = arrived;
  return { ok: true };
}

/** Ends the event. Women going who were not checked in count a no-show. */
export async function finishEvent(
  organizerId: string,
  id: string,
  now: Date,
): Promise<EventChange> {
  const event = events.find((e) => e.id === id);
  if (!event) return { ok: false, reason: 'notFound' };
  if (event.organizerId !== organizerId || !canCheckIn(event, isoDay(now))) {
    return { ok: false, reason: 'notAllowed' };
  }
  event.state = 'finished';
  for (const r of eventRsvps(id)) {
    if (r.status === 'going' && !r.checkedIn) noShows[r.memberId] = (noShows[r.memberId] ?? 0) + 1;
  }
  return { ok: true };
}
