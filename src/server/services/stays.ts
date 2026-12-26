import 'server-only';
import {
  answerDeadline,
  canRequestToBook,
  meetsHostLimit,
  hasErrors,
  validateBookingRequest,
  type BookingRequestErrors,
  type BookingRequestInput,
} from '@/lib/booking-rules';
import {
  arrivalPhase,
  canCancel,
  canWithdraw,
  currentStatus,
  isoDay,
  nextFreeDates,
  overlaps,
  restartedDeadline,
} from '@/lib/stay-rules';
import { mergeTaken, type DateRange } from '@/lib/stay-dates';
import type { Listing } from '@/types/listing';
import type { Member } from '@/types/member';
import type { Stay, StayStatus } from '@/types/stay';
import { messageStore } from '../store/messages';
import { openStayThread, postToStay } from './chats';
import { listingStore } from '../store/listings';
import { NightsTaken, stayStore } from '../store/stays';
import {
  getClosedNights,
  getListing,
  getListings,
  getSearchableListings,
  isPaused,
  isRemoved,
} from './listings';
import { cancelForDeleted } from './deleted-listings';
import { memberMay } from './member-permissions';

/**
 * Stays and booking requests, kept in the database (src/server/store/stays.ts). The
 * 24-hour clock is also worked out when a stay is read, so a page is right to the minute;
 * the timed jobs (src/server/jobs) save the expiry, tell both women, and send the
 * day-before reminder.
 */

export interface StayView {
  stay: Stay;
  /** Status now, with expiry and completion worked out. */
  status: StayStatus;
  listing: Listing;
  /** Only for a confirmed or completed stay. */
  address?: string;
}

async function view(stay: Stay, listing: Listing, now: Date): Promise<StayView> {
  const status = currentStatus(stay, now);
  const showAddress = status === 'confirmed' || status === 'completed';
  // The host's reasons stay with the host: the guest sees a kind standard message.
  const { declineReason, hostCancelReason, ...guestSide } = stay;
  void declineReason;
  void hostCancelReason;
  return {
    stay: guestSide,
    status,
    listing,
    address: showAddress ? await listingStore().address(listing.id) : undefined,
  };
}

export async function getStays(memberId: string, now: Date): Promise<StayView[]> {
  const listings = await getListings();
  const views: StayView[] = [];
  for (const stay of await stayStore().forGuest(memberId)) {
    const listing = listings.find((l) => l.id === stay.listingId);
    if (listing) views.push(await view(stay, listing, now));
  }
  return views;
}

/** Only her own stays: anyone else's id is "not found". */
export async function getStay(
  memberId: string,
  stayId: string,
  now: Date,
): Promise<StayView | null> {
  const stay = await stayStore().get(stayId);
  if (!stay || stay.guestId !== memberId) return null;
  const listing = await getListing(stay.listingId);
  return listing ? view(stay, listing, now) : null;
}

/** Dates other guests hold on a listing: confirmed stays and other bookings. */
async function takenDates(listingId: string, now: Date) {
  const stays = await stayStore().forListings([listingId]);
  return [
    ...(await stayStore().heldNights(listingId)),
    ...stays.filter((stay) => currentStatus(stay, now) === 'confirmed'),
  ];
}

/**
 * Nights nobody can book, for the listing's public calendar: booked, held or closed by the
 * host, joined together so it never says which.
 */
export async function getTakenNights(listingId: string, now: Date): Promise<DateRange[]> {
  const taken = await Promise.all([takenDates(listingId, now), getClosedNights(listingId)]);
  return mergeTaken(taken.flat(), isoDay(now));
}

export type BookResult =
  | { ok: true; stayId: string; threadId: string; reference: string; expiresAt?: string }
  | { ok: false; reason: 'notVerified' | 'notFound' }
  /** An owner turned it off for her role (the Roles page). */
  | { ok: false; reason: 'turnedOff' }
  /** The host takes Trusted guests only (D-17). */
  | { ok: false; reason: 'trustedOnly' }
  | { ok: false; reason: 'invalid'; errors: BookingRequestErrors }
  /** Instant book only: someone booked these dates first. Nothing was booked. */
  | { ok: false; reason: 'datesTaken'; freeDates: { checkIn: string; checkOut: string } };

/**
 * A request for a request-to-book listing, or a confirmed stay for an instant-book one.
 * Neither is a payment: guests pay hosts directly and Maskan never takes money.
 */
export async function book(
  member: Member,
  input: BookingRequestInput,
  now: Date,
): Promise<BookResult> {
  if (!canRequestToBook(member)) return { ok: false, reason: 'notVerified' };
  if (!(await memberMay(member, 'requestStays'))) return { ok: false, reason: 'turnedOff' };
  const listing = await getListing(input.listingId);
  if (!listing || (await isPaused(listing.id)) || (await isRemoved(listing.id))) {
    return { ok: false, reason: 'notFound' };
  }
  // Blocked either way: she cannot ask to stay, and is not told why.
  const host = listing.host.memberId;
  if (
    (await messageStore().isBlocked(host, member.id)) ||
    (await messageStore().isBlocked(member.id, host))
  ) {
    return { ok: false, reason: 'notFound' };
  }
  if (!meetsHostLimit(member, listing)) return { ok: false, reason: 'trustedOnly' };
  const errors = validateBookingRequest(input, listing);
  if (hasErrors(errors)) return { ok: false, reason: 'invalid', errors };

  if (listing.instantBook) {
    const taken = [...(await takenDates(listing.id, now)), ...(await getClosedNights(listing.id))];
    if (taken.some((range) => overlaps(input, range))) {
      return { ok: false, reason: 'datesTaken', freeDates: nextFreeDates(input, taken) };
    }
  }

  const reference = await stayStore().newReference();
  const stay: Stay = {
    id: `stay-${crypto.randomUUID()}`,
    reference,
    listingId: listing.id,
    guestId: member.id,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    guests: input.guests,
    message: input.message.trim(),
    shareWithContacts: input.shareWithContacts,
    instant: listing.instantBook,
    sentAt: now.toISOString(),
    ...(listing.instantBook
      ? { status: 'confirmed', confirmedAt: now.toISOString() }
      : { status: 'requested', expiresAt: answerDeadline(now).toISOString() }),
  };
  try {
    await stayStore().insert(stay);
  } catch (error) {
    // Someone booked the same nights a moment before: nothing was booked.
    if (!(error instanceof NightsTaken)) throw error;
    const taken = [...(await takenDates(listing.id, now)), ...(await getClosedNights(listing.id))];
    return { ok: false, reason: 'datesTaken', freeDates: nextFreeDates(input, taken) };
  }
  // Staff deleted the listing while she was sending it.
  if (await cancelForDeleted(stay, now)) return { ok: false, reason: 'notFound' };
  // The chat opens with her request, so the host can answer or ask.
  const threadId = await openStayThread(stay);
  return { ok: true, stayId: stay.id, threadId, reference, expiresAt: stay.expiresAt };
}

export type StayChange = { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' };

async function own(memberId: string, stayId: string) {
  const stay = await stayStore().get(stayId);
  return stay?.guestId === memberId ? stay : undefined;
}

/** Before the host answers. Costs nothing. */
export async function withdraw(memberId: string, stayId: string, now: Date): Promise<StayChange> {
  const stay = await own(memberId, stayId);
  if (!stay) return { ok: false, reason: 'notFound' };
  if (!canWithdraw(currentStatus(stay, now))) return { ok: false, reason: 'notAllowed' };
  await stayStore().update(stayId, { status: 'withdrawn', expiresAt: undefined });
  return { ok: true };
}

/** Her answer to the host's question. The 24-hour clock restarts, once. */
export async function answerQuestion(
  memberId: string,
  stayId: string,
  answer: string,
  now: Date,
): Promise<StayChange | { ok: false; reason: 'empty' }> {
  const stay = await own(memberId, stayId);
  if (!stay) return { ok: false, reason: 'notFound' };
  if (currentStatus(stay, now) !== 'question' || !stay.question) {
    return { ok: false, reason: 'notAllowed' };
  }
  if (!answer.trim()) return { ok: false, reason: 'empty' };
  const question = { ...stay.question, answer: answer.trim() };
  await postToStay(stay, memberId, question.answer, now);
  await stayStore().update(stayId, {
    status: 'requested',
    question,
    ...(stay.clockRestarted
      ? {}
      : { expiresAt: restartedDeadline(now).toISOString(), clockRestarted: true }),
  });
  return { ok: true };
}

/** After confirmation. Outside the free window it shows on her reviews (Stage 1.6). */
export async function cancel(
  memberId: string,
  stayId: string,
  note: string,
  now: Date,
): Promise<StayChange> {
  const stay = await own(memberId, stayId);
  if (!stay) return { ok: false, reason: 'notFound' };
  if (!canCancel(stay, now)) return { ok: false, reason: 'notAllowed' };
  await stayStore().update(stayId, { status: 'cancelledByGuest' });
  await postToStay(stay, memberId, note, now);
  return { ok: true };
}

/** "I have arrived": her trusted contacts are told (Stage 1.7). */
export async function markArrived(
  memberId: string,
  stayId: string,
  now: Date,
): Promise<StayChange> {
  const stay = await own(memberId, stayId);
  if (!stay) return { ok: false, reason: 'notFound' };
  const phase = arrivalPhase(stay, now);
  if (phase !== 'dayBefore' && phase !== 'arrivalDay') return { ok: false, reason: 'notAllowed' };
  await stayStore().update(stayId, { arrivedAt: now.toISOString() });
  return { ok: true };
}

/** Other rooms in the same city, open on her dates, for declined and expired requests. */
export async function similarStays(stay: Stay, limit = 2): Promise<Listing[]> {
  const listings = await getSearchableListings();
  const city = listings.find((l) => l.id === stay.listingId)?.city;
  return listings
    .filter((l) => l.id !== stay.listingId && l.city === city && l.availableFrom <= stay.checkIn)
    .concat(listings.filter((l) => l.id !== stay.listingId && l.availableFrom > stay.checkIn))
    .slice(0, limit);
}

export type TermsResult = { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' };

/**
 * "We agreed how I pay": the guest or the host of a confirmed, paid stay marks the terms
 * agreed. Maskan never takes the money; this only records that both sides agree.
 */
export async function markTermsAgreed(
  memberId: string,
  stayId: string,
  now: Date,
): Promise<TermsResult> {
  const stay = await stayStore().get(stayId);
  if (!stay) return { ok: false, reason: 'notFound' };
  const listing = await getListing(stay.listingId);
  if (!listing) return { ok: false, reason: 'notFound' };
  const role =
    stay.guestId === memberId ? 'guest' : listing.host.memberId === memberId ? 'host' : null;
  if (!role) return { ok: false, reason: 'notFound' };
  if (currentStatus(stay, now) !== 'confirmed' || listing.price.amount === null) {
    return { ok: false, reason: 'notAllowed' };
  }
  if (stay.termsAgreed?.[role]) return { ok: true };
  await stayStore().update(stayId, {
    termsAgreed: { ...stay.termsAgreed, [role]: now.toISOString() },
  });
  await postToStay(stay, memberId, 'I marked how we agreed to pay as agreed.', now);
  return { ok: true };
}
