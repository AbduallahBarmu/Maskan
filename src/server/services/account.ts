import 'server-only';
import { accountSides, leadSide, type AccountMode } from '@/lib/account-rules';
import { groupStays, isoDay, isWaiting } from '@/lib/stay-rules';
import type { Member } from '@/types/member';
import { getJoinedEvents, organizesEvents, type AttendeeView, type EventView } from './events';
import { getDashboard, getHostListings, type HostStayView } from './hosting';
import { getMyPlans, type PlanMemberView, type PlanView } from './plans';
import { getSlotsToReview, type ReviewSlot } from './reviews';
import { getContacts } from './safety';
import { getSavedListings } from './saved';
import { getStays, type StayView } from './stays';

/**
 * Everything her account page follows up on, read once: what waits on her, what she
 * asked for and what is coming up. Every number is one the app already keeps.
 */

export interface HostSummary {
  /** Requests waiting for her answer, the one closest to expiring first. */
  waiting: HostStayView[];
  /** Confirmed guests arriving in the next 7 days. */
  arrivals: HostStayView[];
  staysHosted: number;
  liveListings: number;
  pausedListings: number;
  hasListings: boolean;
}

export interface EventRequest {
  event: EventView;
  request: AttendeeView;
}

export interface PlanRequest {
  plan: PlanView;
  request: PlanMemberView;
}

export interface AccountSummary {
  /** The side the page leads with: the one she saved, else her first role. */
  mode: AccountMode;
  /** Set when she hosts or chose Hosting. */
  host: HostSummary | null;
  /** Only women who travel have stays. */
  traveler: boolean;
  /** Stays she asked for that still matter: waiting, confirmed, or refused for dates ahead. */
  sentStays: StayView[];
  /** Her next confirmed stay. */
  nextStay: StayView | null;
  upcomingStays: number;
  /** Plans she posted or is in, not cancelled or over. */
  plans: PlanView[];
  /** Plans she asked to join and waits on. */
  sentPlans: PlanView[];
  /** Events she goes to, waits for, or organizes and are not over. */
  events: EventView[];
  /** Events she asked to join and waits on. */
  sentEvents: EventView[];
  organizing: EventView[];
  eventRequests: EventRequest[];
  planRequests: PlanRequest[];
  reviews: ReviewSlot[];
  savedStays: number;
  trustedContacts: number;
}

export interface AccountSides {
  /** Only the sides she has; the switch shows when there are two or more. */
  sides: AccountMode[];
  /** The side the page leads with. */
  mode: AccountMode;
}

export async function getAccountSides(
  member: Pick<Member, 'id' | 'mode' | 'roles'>,
): Promise<AccountSides> {
  const sides = accountSides(member.roles, await organizesEvents(member.id));
  return { sides, mode: leadSide(member.mode, sides) };
}

async function hostSummary(hostId: string, now: Date): Promise<HostSummary> {
  const [dash, listings] = await Promise.all([getDashboard(hostId, now), getHostListings(hostId)]);
  return {
    waiting: dash.needsAnswer,
    arrivals: dash.arrivals,
    staysHosted: dash.staysHosted,
    liveListings: listings.filter((l) => l.state === 'live').length,
    pausedListings: listings.filter((l) => l.state === 'paused').length,
    hasListings: dash.hasListings,
  };
}

export async function getAccountSummary(
  member: Member,
  mode: AccountMode,
  now: Date,
): Promise<AccountSummary> {
  const traveler = member.roles.includes('traveler');
  const hosts = member.roles.includes('host');
  const today = isoDay(now);

  const [host, stays, plans, events, reviews, saved, contacts] = await Promise.all([
    hosts ? hostSummary(member.id, now) : null,
    traveler ? getStays(member.id, now) : [],
    getMyPlans(member.id, now),
    getJoinedEvents(member.id, now),
    getSlotsToReview(member.id, now),
    getSavedListings(member.id),
    getContacts(member.id),
  ]);

  const sentStays = stays
    .filter(
      (v) =>
        isWaiting(v.status) ||
        (v.status === 'confirmed' && v.stay.checkOut > today) ||
        ((v.status === 'declined' || v.status === 'expired') && v.stay.checkIn >= today),
    )
    .sort((a, b) => a.stay.checkIn.localeCompare(b.stay.checkIn));
  const confirmed = groupStays(stays).upcoming.filter((v) => v.status === 'confirmed');

  const current = plans.filter(
    (v) => v.state !== 'archived' && v.state !== 'cancelled' && v.plan.endDate >= today,
  );
  const organizing = events.filter((v) => v.isOrganizer);

  return {
    mode,
    host,
    traveler,
    sentStays,
    nextStay: confirmed[0] ?? null,
    upcomingStays: confirmed.length,
    plans: current.filter((v) => v.state === 'own' || v.state === 'accepted'),
    sentPlans: current.filter((v) => v.state === 'requested'),
    events: events.filter((v) => v.mine?.status !== 'requested'),
    sentEvents: events.filter((v) => !v.isOrganizer && v.mine?.status === 'requested'),
    organizing,
    eventRequests: organizing.flatMap((event) =>
      (event.requests ?? []).map((request) => ({ event, request })),
    ),
    planRequests: current
      .filter((v) => v.canManage)
      .flatMap((plan) =>
        plan.members
          .filter((m) => m.status === 'requested' && !m.expired)
          .map((request) => ({ plan, request })),
      ),
    reviews,
    savedStays: saved.length,
    trustedContacts: contacts.length,
  };
}
