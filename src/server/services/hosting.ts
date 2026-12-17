import { postToStay } from '../mock/messages';
import 'server-only';
import {
  canSubmit,
  emptyDraft,
  LISTING_STEPS,
  requestsClosedByAccepting,
  stepsComplete,
} from '@/lib/hosting-rules';
import { addDays, currentStatus, isoDay, isWaiting, restartedDeadline } from '@/lib/stay-rules';
import type { HostListing, ListingDraft } from '@/types/hosting';
import type { PublicProfile } from '@/types/member';
import type { DeclineReason, HostCancelReason, Stay } from '@/types/stay';
import { hostListings, removedListings } from '../mock/hosting';
import { stays } from '../mock/stays';
import { getListings } from './listings';
import { getPublicProfile } from './members';
import type { StayView } from './stays';

/**
 * The host side: her listings, the requests she answers and her calendar. Mock until
 * Phase 4. Every function takes the host's id and only touches her own listings.
 */

export interface HostStayView extends StayView {
  /** What she may see about the guest: the public profile, never ID or contact. */
  guest: PublicProfile;
}

async function hostListingIds(hostId: string): Promise<Set<string>> {
  const listings = await getListings();
  return new Set(listings.filter((l) => l.host.memberId === hostId).map((l) => l.id));
}

export async function getHostStays(hostId: string, now: Date): Promise<HostStayView[]> {
  const listings = await getListings();
  const mine = await hostListingIds(hostId);
  const views: HostStayView[] = [];
  for (const stay of stays) {
    if (!mine.has(stay.listingId)) continue;
    const listing = listings.find((l) => l.id === stay.listingId)!;
    const guest = await getPublicProfile(stay.guestId, now);
    if (!guest) continue;
    views.push({ stay, status: currentStatus(stay, now), listing, guest });
  }
  return views;
}

export async function getHostStay(
  hostId: string,
  stayId: string,
  now: Date,
): Promise<HostStayView | null> {
  return (await getHostStays(hostId, now)).find((view) => view.stay.id === stayId) ?? null;
}

export interface Dashboard {
  /** Waiting requests, the one closest to expiring first. */
  needsAnswer: HostStayView[];
  /** Confirmed stays starting in the next 7 days. */
  arrivals: HostStayView[];
  staysHosted: number;
  hasListings: boolean;
}

export async function getDashboard(hostId: string, now: Date): Promise<Dashboard> {
  const views = await getHostStays(hostId, now);
  const today = isoDay(now);
  const weekEnd = addDays(today, 7);
  return {
    needsAnswer: views
      .filter((v) => isWaiting(v.status))
      .sort((a, b) => (a.stay.expiresAt ?? '').localeCompare(b.stay.expiresAt ?? '')),
    arrivals: views
      .filter(
        (v) => v.status === 'confirmed' && v.stay.checkIn >= today && v.stay.checkIn <= weekEnd,
      )
      .sort((a, b) => a.stay.checkIn.localeCompare(b.stay.checkIn)),
    staysHosted: views.filter((v) => v.status === 'completed').length,
    hasListings: hostListings.some((l) => l.hostId === hostId),
  };
}

export type HostAnswer =
  { ok: true; closed?: number } | { ok: false; reason: 'notFound' | 'notAllowed' };

async function waitingStay(hostId: string, stayId: string, now: Date): Promise<Stay | null> {
  const view = await getHostStay(hostId, stayId, now);
  return view && isWaiting(view.status) ? view.stay : null;
}

/** Accepts a request. Her address is shared and other requests for those nights close. */
export async function acceptRequest(
  hostId: string,
  stayId: string,
  now: Date,
): Promise<HostAnswer> {
  const stay = await waitingStay(hostId, stayId, now);
  // Held while we check her report: she can decline, not accept.
  if (!stay || stay.heldForReport) return { ok: false, reason: 'notAllowed' };
  stay.status = 'confirmed';
  stay.confirmedAt = now.toISOString();
  stay.expiresAt = undefined;
  const closed = requestsClosedByAccepting(stay, stays).filter(
    (other) => currentStatus(other, now) !== 'expired',
  );
  for (const other of closed) {
    other.status = 'declined';
    other.declineReason = 'datesTaken';
    other.expiresAt = undefined;
  }
  return { ok: true, closed: closed.length };
}

/** The guest sees a kind standard message, never the reason. */
export async function declineRequest(
  hostId: string,
  stayId: string,
  reason: DeclineReason,
  now: Date,
): Promise<HostAnswer> {
  const stay = await waitingStay(hostId, stayId, now);
  if (!stay) return { ok: false, reason: 'notAllowed' };
  stay.status = 'declined';
  stay.declineReason = reason;
  stay.expiresAt = undefined;
  return { ok: true };
}

/** A question pauses the decision: the guest's answer restarts the clock, once. */
export async function askGuest(
  hostId: string,
  stayId: string,
  text: string,
  now: Date,
): Promise<HostAnswer | { ok: false; reason: 'empty' }> {
  if (!text.trim()) return { ok: false, reason: 'empty' };
  const stay = await waitingStay(hostId, stayId, now);
  if (!stay || stay.status === 'question') return { ok: false, reason: 'notAllowed' };
  stay.status = 'question';
  stay.question = { text: text.trim(), askedAt: now.toISOString() };
  postToStay(stay, hostId, stay.question.text, now);
  if (!stay.clockRestarted) {
    stay.expiresAt = restartedDeadline(now).toISOString();
    stay.clockRestarted = true;
  }
  return { ok: true };
}

/** Cancels a confirmed stay. A safety reason goes to moderators, not onto her profile. */
export async function cancelAsHost(
  hostId: string,
  stayId: string,
  reason: HostCancelReason,
  note: string,
  now: Date,
): Promise<HostAnswer> {
  const view = await getHostStay(hostId, stayId, now);
  if (!view || view.status !== 'confirmed' || isoDay(now) >= view.stay.checkOut) {
    return { ok: false, reason: 'notAllowed' };
  }
  view.stay.status = 'cancelledByHost';
  postToStay(view.stay, hostId, note, now);
  view.stay.hostCancelReason = reason;
  return { ok: true };
}

// Listings -------------------------------------------------------------------

export async function getHostListings(hostId: string): Promise<HostListing[]> {
  return hostListings.filter((l) => l.hostId === hostId);
}

export async function getHostListing(hostId: string, id: string): Promise<HostListing | null> {
  return hostListings.find((l) => l.id === id && l.hostId === hostId) ?? null;
}

export async function createDraft(hostId: string): Promise<HostListing> {
  const listing: HostListing = {
    id: `hl-${crypto.randomUUID().slice(0, 8)}`,
    hostId,
    state: 'draft',
    stepsDone: 0,
    draft: emptyDraft(),
  };
  hostListings.push(listing);
  return listing;
}

export type DraftSave =
  { ok: true; listing: HostListing } | { ok: false; reason: 'notFound' | 'notAllowed' };

/**
 * Saves the draft as it is, valid or not, so "Save draft and leave" never loses work.
 * A live listing's changes go back to review in Phase 4; the mock only edits drafts.
 */
export async function saveDraft(
  hostId: string,
  id: string,
  draft: ListingDraft,
): Promise<DraftSave> {
  const listing = await getHostListing(hostId, id);
  if (!listing) return { ok: false, reason: 'notFound' };
  if (listing.state === 'underReview') return { ok: false, reason: 'notAllowed' };
  listing.draft = { ...draft, photos: draft.photos.slice(0, 20) };
  listing.stepsDone = stepsComplete(listing.draft);
  return { ok: true, listing };
}

export async function submitForReview(hostId: string, id: string, now: Date): Promise<DraftSave> {
  const listing = await getHostListing(hostId, id);
  if (!listing) return { ok: false, reason: 'notFound' };
  const editable =
    listing.state === 'draft' || listing.state === 'changesNeeded' || listing.state === 'rejected';
  if (!editable || !canSubmit(listing.draft)) return { ok: false, reason: 'notAllowed' };
  listing.state = 'underReview';
  listing.stepsDone = LISTING_STEPS;
  listing.submittedAt = now.toISOString();
  listing.fixes = undefined;
  listing.rejectionReason = undefined;
  return { ok: true, listing };
}

/** Paused listings leave search. Confirmed stays still happen until she cancels them. */
export async function setPaused(hostId: string, id: string, paused: boolean): Promise<DraftSave> {
  const listing = await getHostListing(hostId, id);
  if (!listing) return { ok: false, reason: 'notFound' };
  if (paused ? listing.state !== 'live' : listing.state !== 'paused') {
    return { ok: false, reason: 'notAllowed' };
  }
  listing.state = paused ? 'paused' : 'live';
  return { ok: true, listing };
}

export type RemoveResult =
  | { ok: true; listingId?: string }
  | { ok: false; reason: 'notFound' | 'underReview' | 'staysBooked'; count?: number };

/**
 * Removes a listing for good. Refused while a stay or a waiting request on it is still to
 * come: she honours or cancels each one first. Past stays keep their history.
 */
export async function removeListing(hostId: string, id: string, now: Date): Promise<RemoveResult> {
  const listing = await getHostListing(hostId, id);
  if (!listing) return { ok: false, reason: 'notFound' };
  if (listing.state === 'underReview') return { ok: false, reason: 'underReview' };
  const today = isoDay(now);
  const booked = listing.listingId
    ? stays.filter((s) => {
        if (s.listingId !== listing.listingId || s.checkOut < today) return false;
        const status = currentStatus(s, now);
        return status === 'confirmed' || isWaiting(status);
      }).length
    : 0;
  if (booked > 0) return { ok: false, reason: 'staysBooked', count: booked };
  if (listing.listingId) removedListings.add(listing.listingId);
  hostListings.splice(hostListings.indexOf(listing), 1);
  return { ok: true, listingId: listing.listingId };
}

// Calendar -------------------------------------------------------------------

export interface CalendarDay {
  date: string;
  state: 'free' | 'closed' | 'booked';
  guest?: string;
  stayId?: string;
}

export interface CalendarRow {
  hostListingId: string;
  title: string;
  days: CalendarDay[];
}

/** One row per live or paused listing, for `days` days from `from`. */
export async function getCalendar(
  hostId: string,
  from: string,
  days: number,
  now: Date,
): Promise<CalendarRow[]> {
  const views = await getHostStays(hostId, now);
  return (await getHostListings(hostId))
    .filter((l) => (l.state === 'live' || l.state === 'paused') && l.listingId)
    .map((l) => ({
      hostListingId: l.id,
      title: l.draft.title,
      days: Array.from({ length: days }, (_, i) => {
        const date = addDays(from, i);
        const booked = views.find(
          (v) =>
            v.listing.id === l.listingId &&
            v.status === 'confirmed' &&
            v.stay.checkIn <= date &&
            date < v.stay.checkOut,
        );
        if (booked) {
          return { date, state: 'booked', guest: booked.guest.firstName, stayId: booked.stay.id };
        }
        return { date, state: l.draft.closedDates.includes(date) ? 'closed' : 'free' };
      }),
    }));
}

/** Tap a free day to close it, a closed day to open it. Booked days stay booked. */
export async function toggleDay(
  hostId: string,
  id: string,
  date: string,
  now: Date,
): Promise<DraftSave> {
  const listing = await getHostListing(hostId, id);
  if (!listing) return { ok: false, reason: 'notFound' };
  const [row] = await getCalendar(hostId, date, 1, now).then((rows) =>
    rows.filter((r) => r.hostListingId === id),
  );
  if (!row || row.days[0].state === 'booked' || date < isoDay(now)) {
    return { ok: false, reason: 'notAllowed' };
  }
  const closed = listing.draft.closedDates;
  listing.draft.closedDates = closed.includes(date)
    ? closed.filter((d) => d !== date)
    : [...closed, date];
  return { ok: true, listing };
}

/**
 * Confirmed stays she cancelled as host in the last 12 months, shown on her profile.
 * A cancellation for a safety reason never counts: she reports it instead.
 */
export async function countHostCancellations(hostId: string, now: Date): Promise<number> {
  const mine = new Set(
    (await getListings()).filter((l) => l.host.memberId === hostId).map((l) => l.id),
  );
  const since = addDays(isoDay(now), -365);
  return stays.filter(
    (s) =>
      mine.has(s.listingId) &&
      s.status === 'cancelledByHost' &&
      s.hostCancelReason !== 'safety' &&
      s.checkIn >= since,
  ).length;
}
