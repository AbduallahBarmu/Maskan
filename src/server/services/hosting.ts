import { postToStay } from './chats';
import 'server-only';
import { getHostReplies, type HostReplies } from './host-stats';
import {
  canSubmit,
  editsWaiting,
  emptyDraft,
  isPublished,
  LISTING_STEPS,
  requestsClosedByAccepting,
  stepsComplete,
} from '@/lib/hosting-rules';
import { addDays, currentStatus, isoDay, isWaiting, restartedDeadline } from '@/lib/stay-rules';
import type { HostListing, ListingDraft } from '@/types/hosting';
import type { PublicProfile } from '@/types/member';
import type { DeclineReason, HostCancelReason, Stay } from '@/types/stay';
import { listingStore } from '../store/listings';
import { memberStore } from '../store/members';
import { NightsTaken, stayStore } from '../store/stays';
import { getListings, isRemoved } from './listings';
import { cancelForDeleted } from './deleted-listings';
import { getPublicProfile } from './members';
import type { StayView } from './stays';
import { memberMay } from './member-permissions';

/**
 * The host side: her listings, the requests she answers and her calendar, kept in the
 * database. Every function takes the host's id and only touches her own listings.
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
  for (const stay of await stayStore().forListings(mine)) {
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
  /** Her response rate and reply speed, from her real requests. */
  replies: HostReplies;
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
    replies: (await getHostReplies())(hostId),
    hasListings: (await listingStore().forHost(hostId)).length > 0,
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
  if (!stay || stay.heldForReport || (await isRemoved(stay.listingId))) {
    return { ok: false, reason: 'notAllowed' };
  }
  try {
    await stayStore().update(stayId, {
      status: 'confirmed',
      confirmedAt: now.toISOString(),
      expiresAt: undefined,
    });
  } catch (error) {
    // She closed one of those nights, or another stay holds it: she cannot accept.
    if (error instanceof NightsTaken) return { ok: false, reason: 'notAllowed' };
    throw error;
  }
  // Staff deleted the listing while she was accepting: Maskan's answer stands.
  if (await cancelForDeleted(stay, now)) return { ok: false, reason: 'notAllowed' };
  const others = await stayStore().forListings([stay.listingId]);
  const closed = requestsClosedByAccepting(stay, others).filter(
    (other) => currentStatus(other, now) !== 'expired',
  );
  for (const other of closed) {
    await stayStore().update(other.id, {
      status: 'declined',
      declineReason: 'datesTaken',
      expiresAt: undefined,
    });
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
  await stayStore().update(stayId, {
    status: 'declined',
    declineReason: reason,
    expiresAt: undefined,
  });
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
  const question = { text: text.trim(), askedAt: now.toISOString() };
  await stayStore().update(stayId, {
    status: 'question',
    question,
    ...(stay.clockRestarted
      ? {}
      : { expiresAt: restartedDeadline(now).toISOString(), clockRestarted: true }),
  });
  await postToStay(stay, hostId, question.text, now);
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
  await stayStore().update(stayId, { status: 'cancelledByHost', hostCancelReason: reason });
  await postToStay(view.stay, hostId, note, now);
  return { ok: true };
}

// Listings -------------------------------------------------------------------

export async function getHostListings(hostId: string): Promise<HostListing[]> {
  return (await listingStore().forHost(hostId)).map((r) => r.host);
}

export async function getHostListing(hostId: string, id: string): Promise<HostListing | null> {
  const record = await listingStore().get(id);
  return record && !record.removed && record.host.hostId === hostId ? record.host : null;
}

export async function createDraft(hostId: string): Promise<HostListing> {
  return listingStore().create(hostId, emptyDraft());
}

export type DraftSave =
  | { ok: true; listing: HostListing }
  | { ok: false; reason: 'notFound' | 'notAllowed' | 'turnedOff' };

/**
 * Saves the draft as it is, valid or not, so "Save draft and leave" never loses work.
 * On a live or paused listing this is her working copy: guests keep seeing the approved
 * listing until a moderator approves the changes she sends.
 */
export async function saveDraft(
  hostId: string,
  id: string,
  draft: ListingDraft,
): Promise<DraftSave> {
  const listing = await getHostListing(hostId, id);
  if (!listing) return { ok: false, reason: 'notFound' };
  if (listing.state === 'underReview' || editsWaiting(listing)) {
    return { ok: false, reason: 'notAllowed' };
  }
  // Closed days belong to the calendar, not to the form.
  const saved = {
    ...draft,
    photos: draft.photos.slice(0, 20),
    closedDates: listing.draft.closedDates,
  };
  const stepsDone = stepsComplete(saved);
  await listingStore().update(id, { draft: saved, stepsDone });
  return { ok: true, listing: { ...listing, draft: saved, stepsDone } };
}

/** Whether she may send a listing nobody has seen yet. What she already sent goes on. */
async function maySubmitNew(hostId: string): Promise<boolean> {
  const host = await memberStore().get(hostId);
  return !!host && (await memberMay(host, 'publishListings'));
}

export async function submitForReview(hostId: string, id: string, now: Date): Promise<DraftSave> {
  const listing = await getHostListing(hostId, id);
  if (!listing) return { ok: false, reason: 'notFound' };
  const submittedAt = now.toISOString();
  // Changes to a live or paused listing: it stays as it is for guests while a moderator looks.
  if (isPublished(listing)) {
    if (editsWaiting(listing) || !canSubmit(listing.draft)) {
      return { ok: false, reason: 'notAllowed' };
    }
    await listingStore().update(id, { submittedAt, fixes: null, rejectionReason: null });
    const { fixes, rejectionReason, ...rest } = listing;
    void fixes;
    void rejectionReason;
    return { ok: true, listing: { ...rest, submittedAt } };
  }
  const editable =
    listing.state === 'draft' || listing.state === 'changesNeeded' || listing.state === 'rejected';
  if (!editable || !canSubmit(listing.draft)) return { ok: false, reason: 'notAllowed' };
  if (listing.state === 'draft' && !(await maySubmitNew(hostId))) {
    return { ok: false, reason: 'turnedOff' };
  }
  await listingStore().update(id, {
    state: 'underReview',
    stepsDone: LISTING_STEPS,
    submittedAt,
    fixes: null,
    rejectionReason: null,
  });
  const { fixes, rejectionReason, ...rest } = listing;
  void fixes;
  void rejectionReason;
  return {
    ok: true,
    listing: { ...rest, state: 'underReview', stepsDone: LISTING_STEPS, submittedAt },
  };
}

/** Paused listings leave search. Confirmed stays still happen until she cancels them. */
export async function setPaused(hostId: string, id: string, paused: boolean): Promise<DraftSave> {
  const listing = await getHostListing(hostId, id);
  if (!listing) return { ok: false, reason: 'notFound' };
  if (paused ? listing.state !== 'live' : listing.state !== 'paused') {
    return { ok: false, reason: 'notAllowed' };
  }
  const state = paused ? 'paused' : 'live';
  await listingStore().update(id, { state });
  return { ok: true, listing: { ...listing, state } };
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
    ? (await stayStore().forListings([listing.listingId])).filter((s) => {
        if (s.checkOut < today) return false;
        const status = currentStatus(s, now);
        return status === 'confirmed' || isWaiting(status);
      }).length
    : 0;
  if (booked > 0) return { ok: false, reason: 'staysBooked', count: booked };
  await listingStore().remove(id);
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
  const closing = !closed.includes(date);
  await listingStore().setClosed(id, date, closing);
  const closedDates = closing ? [...closed, date] : closed.filter((d) => d !== date);
  return { ok: true, listing: { ...listing, draft: { ...listing.draft, closedDates } } };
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
  return (await stayStore().forListings(mine)).filter(
    (s) => s.status === 'cancelledByHost' && s.hostCancelReason !== 'safety' && s.checkIn >= since,
  ).length;
}
