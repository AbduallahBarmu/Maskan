import 'server-only';
import {
  answerDeadline,
  bookingReference,
  canRequestToBook,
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
  nextFreeDates,
  overlaps,
  restartedDeadline,
} from '@/lib/stay-rules';
import type { Listing } from '@/types/listing';
import type { Member } from '@/types/member';
import type { Stay, StayStatus } from '@/types/stay';
import { blocks, postToStay, threadIdForStay } from '../mock/messages';
import { addresses, otherGuestsDates, stays } from '../mock/stays';
import {
  getClosedNights,
  getListing,
  getListings,
  getSearchableListings,
  isPaused,
  isRemoved,
} from './listings';

/**
 * Stays and booking requests. Mock until Phase 4, when they live in the database and
 * the 24-hour clock and reminders run as background jobs.
 */

export interface StayView {
  stay: Stay;
  /** Status now, with expiry and completion worked out. */
  status: StayStatus;
  listing: Listing;
  /** Only for a confirmed or completed stay. */
  address?: string;
}

function view(stay: Stay, listing: Listing, now: Date): StayView {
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
    address: showAddress ? addresses[listing.id] : undefined,
  };
}

export async function getStays(memberId: string, now: Date): Promise<StayView[]> {
  const listings = await getListings();
  return stays
    .filter((stay) => stay.guestId === memberId)
    .flatMap((stay) => {
      const listing = listings.find((l) => l.id === stay.listingId);
      return listing ? [view(stay, listing, now)] : [];
    });
}

/** Only her own stays: anyone else's id is "not found". */
export async function getStay(
  memberId: string,
  stayId: string,
  now: Date,
): Promise<StayView | null> {
  const stay = stays.find((s) => s.id === stayId && s.guestId === memberId);
  if (!stay) return null;
  const listing = await getListing(stay.listingId);
  return listing ? view(stay, listing, now) : null;
}

/** Dates other guests hold on a listing: confirmed stays and instant bookings. */
function takenDates(listingId: string, now: Date) {
  return [
    ...otherGuestsDates.filter((range) => range.listingId === listingId),
    ...stays.filter(
      (stay) => stay.listingId === listingId && currentStatus(stay, now) === 'confirmed',
    ),
  ];
}

export type BookResult =
  | { ok: true; stayId: string; threadId: string; reference: string; expiresAt?: string }
  | { ok: false; reason: 'notVerified' | 'notFound' }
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
  const listing = await getListing(input.listingId);
  if (!listing || (await isPaused(listing.id)) || (await isRemoved(listing.id))) {
    return { ok: false, reason: 'notFound' };
  }
  // Blocked either way: she cannot ask to stay, and is not told why.
  const host = listing.host.memberId;
  if (
    blocks.some(
      (b) =>
        (b.blockerId === host && b.blockedId === member.id) ||
        (b.blockerId === member.id && b.blockedId === host),
    )
  ) {
    return { ok: false, reason: 'notFound' };
  }
  const errors = validateBookingRequest(input, listing);
  if (hasErrors(errors)) return { ok: false, reason: 'invalid', errors };

  if (listing.instantBook) {
    const taken = [...takenDates(listing.id, now), ...(await getClosedNights(listing.id))];
    if (taken.some((range) => overlaps(input, range))) {
      return { ok: false, reason: 'datesTaken', freeDates: nextFreeDates(input, taken) };
    }
  }

  const reference = bookingReference(1000 + stays.length * 7 + now.getSeconds());
  const stay: Stay = {
    id: `stay-${crypto.randomUUID().slice(0, 8)}`,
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
  stays.push(stay);
  // The chat opens with her request, so the host can answer or ask.
  const threadId = threadIdForStay(stay);
  return { ok: true, stayId: stay.id, threadId, reference, expiresAt: stay.expiresAt };
}

export type StayChange = { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' };

async function own(memberId: string, stayId: string) {
  return stays.find((s) => s.id === stayId && s.guestId === memberId);
}

/** Before the host answers. Costs nothing. */
export async function withdraw(memberId: string, stayId: string, now: Date): Promise<StayChange> {
  const stay = await own(memberId, stayId);
  if (!stay) return { ok: false, reason: 'notFound' };
  if (!canWithdraw(currentStatus(stay, now))) return { ok: false, reason: 'notAllowed' };
  stay.status = 'withdrawn';
  stay.expiresAt = undefined;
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
  stay.question.answer = answer.trim();
  postToStay(stay, memberId, stay.question.answer, now);
  stay.status = 'requested';
  if (!stay.clockRestarted) {
    stay.expiresAt = restartedDeadline(now).toISOString();
    stay.clockRestarted = true;
  }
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
  stay.status = 'cancelledByGuest';
  postToStay(stay, memberId, note, now);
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
  stay.arrivedAt = now.toISOString();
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
  const stay = stays.find((s) => s.id === stayId);
  if (!stay) return { ok: false, reason: 'notFound' };
  const listing = await getListing(stay.listingId);
  if (!listing) return { ok: false, reason: 'notFound' };
  const role =
    stay.guestId === memberId ? 'guest' : listing.host.memberId === memberId ? 'host' : null;
  if (!role) return { ok: false, reason: 'notFound' };
  if (currentStatus(stay, now) !== 'confirmed' || listing.price.amount === null) {
    return { ok: false, reason: 'notAllowed' };
  }
  stay.termsAgreed ??= {};
  if (stay.termsAgreed[role]) return { ok: true };
  stay.termsAgreed[role] = now.toISOString();
  postToStay(stay, memberId, 'I marked how we agreed to pay as agreed.', now);
  return { ok: true };
}
