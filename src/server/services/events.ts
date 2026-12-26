import 'server-only';
import { canRequestToBook } from '@/lib/booking-rules';
import {
  canCheckIn,
  canRsvp,
  goingCount,
  isRunning,
  matchesEvent,
  maySeeEvent,
  nextOnWaitlist,
  placesLeft,
  rsvpOutcome,
  validateEvent,
  waitlistPosition,
  type EventErrors,
  type EventFilters,
} from '@/lib/event-rules';
import { eventReviewText } from '@/lib/post-review';
import { isoDay } from '@/lib/stay-rules';
import type { EventInput, MaskanEvent, Rsvp } from '@/types/event';
import type { Member, PublicProfile } from '@/types/member';
import { joinGroupThread, leaveGroupThread, postToGroup } from './chats';
import { adminStore } from '../store/admin';
import { eventStore } from '../store/events';
import { getPublicProfile } from './members';
import { hiddenAmong } from './admin/visibility';
import { keepEventPictures, removePictureFiles } from './event-pictures';
import { memberMay } from './member-permissions';

/**
 * Events service: events and RSVPs, through the event store. In Phase 6 reminders and
 * changes go out by email and SMS too.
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
  /** Organizer only: it was live and staff took it down. */
  takenDown: boolean;
  /** She has too many no-shows to say she is coming. */
  limited: boolean;
}

function eventRsvps(eventId: string): Promise<Rsvp[]> {
  return eventStore().rsvps(eventId);
}

async function held(organizerId: string): Promise<number> {
  const finished = (await eventStore().all()).filter(
    (e) => e.organizerId === organizerId && e.state === 'finished',
  ).length;
  return (await eventStore().heldBefore(organizerId)) + finished;
}

function threadFor(event: MaskanEvent, list: Rsvp[]): Promise<string> {
  const going = list.filter((r) => r.status === 'going').map((r) => r.memberId);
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
  const list = await eventRsvps(event.id);
  const mine = list.find((r) => r.memberId === viewerId);
  const isOrganizer = event.organizerId === viewerId;
  const isGoing = mine?.status === 'going';
  // Why it was refused is between the organizer and the moderator.
  const shown = isOrganizer
    ? event
    : { ...event, rejectionReason: undefined, rejectedBy: undefined };
  return {
    event: shown,
    organizer,
    eventsHeld: await held(event.organizerId),
    isOrganizer,
    mine,
    going: goingCount(list),
    placesLeft: placesLeft(event, list),
    waitlistPosition: waitlistPosition(list, viewerId),
    meetingPoint: isGoing || isOrganizer ? event.meetingPoint : undefined,
    threadId:
      (isGoing || isOrganizer) &&
      (goingCount(list) > 0 || (event.state !== 'underReview' && event.state !== 'rejected'))
        ? await threadFor(event, list)
        : undefined,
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
    canCheckIn: isOrganizer && canCheckIn(event, list, isoDay(now)),
    takenDown:
      isOrganizer &&
      event.state === 'rejected' &&
      (await adminStore().takenDown('event')).has(event.id),
    limited: !canRsvp(await eventStore().noShows(viewerId)),
  };
}

export async function getEvents(
  viewerId: string,
  filters: EventFilters,
  now: Date,
): Promise<EventView[]> {
  const today = isoDay(now);
  const events = await eventStore().all();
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
  const answered = new Map(
    (await eventStore().rsvpsOf(viewerId)).filter(open).map((r) => [r.eventId, r]),
  );
  const found = (await eventStore().all())
    .filter((e) =>
      e.organizerId === viewerId
        ? e.state !== 'finished' && e.state !== 'cancelled'
        : e.state !== 'finished' &&
          e.state !== 'cancelled' &&
          e.date >= today &&
          answered.has(e.id) &&
          maySeeEvent(e, viewerId, [answered.get(e.id)!]),
    )
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  const views = await Promise.all(found.map((e) => view(e, viewerId, now)));
  return views.filter((v): v is EventView => v !== null);
}

/** Does she run an event that is not over? Then organizing is one of her sides. */
export async function organizesEvents(memberId: string): Promise<boolean> {
  return (await eventStore().all()).some(
    (e) => e.organizerId === memberId && e.state !== 'finished' && e.state !== 'cancelled',
  );
}

export async function getEvent(viewerId: string, id: string, now: Date): Promise<EventView | null> {
  const event = await eventStore().get(id);
  if (!event) return null;
  if (!maySeeEvent(event, viewerId, await eventRsvps(id))) return null;
  return view(event, viewerId, now);
}

export type RsvpResult =
  | { ok: true; status: 'going' | 'requested' | 'waitlist' }
  | { ok: false; reason: 'notFound' | 'notVerified' | 'notAllowed' | 'limited' | 'turnedOff' };

/** "I am coming": going, a request to the organizer, or the waitlist when full. */
export async function rsvp(member: Member, id: string, now: Date): Promise<RsvpResult> {
  const event = await eventStore().get(id);
  if (!event || event.state !== 'live' || event.date < isoDay(now))
    return { ok: false, reason: 'notFound' };
  if (!canRequestToBook(member)) return { ok: false, reason: 'notVerified' };
  if (!(await memberMay(member, 'joinEvents'))) return { ok: false, reason: 'turnedOff' };
  if (event.organizerId === member.id) return { ok: false, reason: 'notAllowed' };
  if (!canRsvp(await eventStore().noShows(member.id))) return { ok: false, reason: 'limited' };
  const list = await eventRsvps(id);
  const existing = list.find((r) => r.memberId === member.id);
  if (existing && existing.status !== 'cancelled') return { ok: false, reason: 'notAllowed' };
  const status = rsvpOutcome(event, list);
  const entry: Rsvp = { eventId: id, memberId: member.id, status, at: now.toISOString() };
  if (existing) Object.assign(existing, entry);
  else list.push(entry);
  await eventStore().saveRsvps(id, list);
  if (status === 'going') await threadFor(event, list);
  return { ok: true, status };
}

export type EventChange = { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' };

/** Moves the first woman on the waitlist into a freed place. The caller saves the list. */
async function fillFromWaitlist(event: MaskanEvent, list: Rsvp[], now: Date) {
  if (placesLeft(event, list) === 0) return;
  const next = nextOnWaitlist(list);
  if (!next) return;
  // TODO(Phase 6): offer the place for 12 hours by SMS before giving it away.
  next.status = event.approval ? 'requested' : 'going';
  next.at = now.toISOString();
  if (next.status === 'going') await threadFor(event, list);
}

/** "I cannot come" or "Leave waitlist": her place goes to the next woman. */
export async function cancelRsvp(memberId: string, id: string, now: Date): Promise<EventChange> {
  const event = await eventStore().get(id);
  const list = await eventRsvps(id);
  const mine = list.find((r) => r.memberId === memberId && r.status !== 'cancelled');
  if (!event || !mine) return { ok: false, reason: 'notFound' };
  if (mine.status === 'declined') return { ok: false, reason: 'notAllowed' };
  mine.status = 'cancelled';
  mine.at = now.toISOString();
  await leaveGroupThread('event', id, memberId);
  await fillFromWaitlist(event, list, now);
  await eventStore().saveRsvps(id, list);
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
  const event = await eventStore().get(id);
  const list = await eventRsvps(id);
  const request = list.find((r) => r.memberId === memberId && r.status === 'requested');
  if (!event || !request) return { ok: false, reason: 'notFound' };
  if (event.organizerId !== organizerId) return { ok: false, reason: 'notAllowed' };
  if (answer === 'decline') {
    request.status = 'declined';
    await eventStore().saveRsvps(id, list);
    return { ok: true };
  }
  // Nobody new gets in until a moderator approves it.
  if (event.state !== 'live') return { ok: false, reason: 'notAllowed' };
  request.status = placesLeft(event, list) > 0 ? 'going' : 'waitlist';
  request.at = now.toISOString();
  await eventStore().saveRsvps(id, list);
  if (request.status === 'going') await threadFor(event, list);
  return { ok: true };
}

export type CreateResult =
  | { ok: true; id: string; state: 'underReview' }
  | { ok: false; reason: 'notVerified' | 'turnedOff' }
  | { ok: false; reason: 'invalid'; errors: EventErrors };

/** Keeps ids unique when two are made in the same millisecond. */
let created = 0;

/** Every event waits for a moderator before other women see it. */
export async function createEvent(
  member: Member,
  input: EventInput,
  now: Date,
): Promise<CreateResult> {
  if (!canRequestToBook(member)) return { ok: false, reason: 'notVerified' };
  if (!(await memberMay(member, 'createEvents'))) return { ok: false, reason: 'turnedOff' };
  const errors = validateEvent(input, isoDay(now));
  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
  const id = `event-${now.getTime().toString(36)}-${++created}`;
  const pictures = await keepEventPictures(member.id, id, {}, input.pictures);
  if (!pictures.ok) return { ok: false, reason: 'invalid', errors: { pictures: 'required' } };
  await eventStore().insert({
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
    state: 'underReview',
    ...pictures.images,
    createdAt: now.toISOString(),
  });
  return { ok: true, id, state: 'underReview' };
}

/** Everyone going is told; in Phase 6 by email and SMS too. */
/** Her event as the form shows it, if she organizes it and it has not happened. */
export async function getEventToEdit(organizerId: string, id: string): Promise<EventInput | null> {
  const e = await eventStore().get(id);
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
    pictures: { card: e.cardImage ?? null, banner: e.bannerImage ?? null },
  };
}

export type EditEventResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'notAllowed' }
  | { ok: false; reason: 'invalid'; errors: EventErrors };

/**
 * The organizer changes her event before it happens. A new date, time or meeting point
 * asks every woman going whether she still comes, and the group is told in its chat. A new
 * title, description, area, meeting point or picture goes back to a moderator.
 */
export async function editEvent(
  organizerId: string,
  id: string,
  input: EventInput,
  now: Date,
): Promise<EditEventResult> {
  const event = await eventStore().get(id);
  if (!event) return { ok: false, reason: 'notFound' };
  if (
    event.organizerId !== organizerId ||
    (event.state !== 'live' && event.state !== 'underReview')
  ) {
    return { ok: false, reason: 'notAllowed' };
  }
  const errors = validateEvent(input, isoDay(now));
  const list = await eventRsvps(id);
  if (input.capacity < goingCount(list)) errors.capacity = 'belowGoing';
  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
  const pictures = await keepEventPictures(organizerId, id, event, input.pictures);
  if (!pictures.ok) return { ok: false, reason: 'invalid', errors: { pictures: 'required' } };
  const moved =
    input.date !== event.date ||
    input.startTime !== event.startTime ||
    input.meetingPoint.trim() !== event.meetingPoint;
  const running = isRunning(event, list);
  // Taking a picture away needs no second look; a new one does.
  const { cardImage, bannerImage } = event;
  if (
    pictures.added ||
    eventReviewText({ ...input, cardImage, bannerImage }) !== eventReviewText(event)
  ) {
    event.state = 'underReview';
  }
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
    ...pictures.images,
  });
  if (moved && running) {
    for (const r of list) if (r.status === 'going') r.askStillComing = true;
    await postToGroup(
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
    await fillFromWaitlist(event, list, now);
    if (list.filter((r) => r.status === 'waitlist').length === before) break;
  }
  await eventStore().save(event);
  await eventStore().saveRsvps(id, list);
  await removePictureFiles(pictures.replaced);
  return { ok: true };
}

/** "Yes, I am still coming", after the organizer changed the time or place. */
export async function confirmStillComing(memberId: string, id: string): Promise<EventChange> {
  const list = await eventRsvps(id);
  const entry = list.find((r) => r.memberId === memberId && r.status === 'going');
  if (!entry) return { ok: false, reason: 'notFound' };
  entry.askStillComing = false;
  await eventStore().saveRsvps(id, list);
  return { ok: true };
}

export async function cancelEvent(
  organizerId: string,
  id: string,
  now: Date,
): Promise<EventChange> {
  const event = await eventStore().get(id);
  if (!event) return { ok: false, reason: 'notFound' };
  if (
    event.organizerId !== organizerId ||
    (event.state !== 'live' && event.state !== 'underReview')
  ) {
    return { ok: false, reason: 'notAllowed' };
  }
  event.state = 'cancelled';
  await eventStore().save(event);
  await postToGroup('event', id, organizerId, 'I am sorry, I had to cancel this event.', now);
  return { ok: true };
}

export async function checkIn(
  organizerId: string,
  id: string,
  memberId: string,
  arrived: boolean,
  now: Date,
): Promise<EventChange> {
  const event = await eventStore().get(id);
  const list = await eventRsvps(id);
  const entry = list.find((r) => r.memberId === memberId && r.status === 'going');
  if (!event || !entry) return { ok: false, reason: 'notFound' };
  if (event.organizerId !== organizerId || !canCheckIn(event, list, isoDay(now))) {
    return { ok: false, reason: 'notAllowed' };
  }
  entry.checkedIn = arrived;
  await eventStore().saveRsvps(id, list);
  return { ok: true };
}

/** Ends the event. Women going who were not checked in count a no-show. */
export async function finishEvent(
  organizerId: string,
  id: string,
  now: Date,
): Promise<EventChange> {
  const event = await eventStore().get(id);
  if (!event) return { ok: false, reason: 'notFound' };
  const list = await eventRsvps(id);
  if (event.organizerId !== organizerId || !canCheckIn(event, list, isoDay(now))) {
    return { ok: false, reason: 'notAllowed' };
  }
  event.state = 'finished';
  await eventStore().save(event);
  const missed = list.filter((r) => r.status === 'going' && !r.checkedIn);
  await eventStore().addNoShows(missed.map((r) => r.memberId));
  return { ok: true };
}
