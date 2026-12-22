import type { PlanInput, PlanMember, TravelPlan } from '@/types/plan';
import { addDays } from './stay-rules';

export const JOIN_REQUEST_DAYS = 7;
export const PLAN_DESCRIPTION_MAX = 500;
export const PLAN_MAX_PLACES = 10;

/**
 * Plans show cities and dates only. Text that looks like a street address, a hotel or a
 * phone number is refused, so the poster can take it out before publishing.
 */
const placeDetail = [
  /\b(hotel|otel|hostel|apart(ment)?|daire|residence)\b/i,
  /\b(street|st\.|avenue|ave\.|road|rd\.|cadde(si)?|cad\.|sokak|sokağı|sk\.|mahalle(si)?|mah\.|bulvar[ıi]?)\b/i,
  /\bno\s*[:.]?\s*\d+/i,
  /(?:\+?\d[\s.-]?){7,}/,
];

export function hasPlaceDetail(text: string): boolean {
  return placeDetail.some((pattern) => pattern.test(text));
}

export type PlanErrors = Partial<
  Record<
    'from' | 'to' | 'startDate' | 'endDate' | 'purpose' | 'transport' | 'description' | 'places',
    'required' | 'past' | 'beforeStart' | 'placeDetail' | 'tooLong' | 'range' | 'belowAccepted'
  >
>;

export function validatePlan(input: PlanInput, today: string): PlanErrors {
  const errors: PlanErrors = {};
  const [from, ...to] = input.route.map((c) => c.trim());
  if (!from) errors.from = 'required';
  else if (hasPlaceDetail(from)) errors.from = 'placeDetail';
  if (to.filter(Boolean).length === 0) errors.to = 'required';
  else if (to.some(hasPlaceDetail)) errors.to = 'placeDetail';
  if (!input.startDate) errors.startDate = 'required';
  else if (input.startDate < today) errors.startDate = 'past';
  if (!input.endDate) errors.endDate = 'required';
  else if (input.startDate && input.endDate < input.startDate) errors.endDate = 'beforeStart';
  if (!input.purpose) errors.purpose = 'required';
  if (!input.transport) errors.transport = 'required';
  if (input.description.length > PLAN_DESCRIPTION_MAX) errors.description = 'tooLong';
  else if (hasPlaceDetail(input.description)) errors.description = 'placeDetail';
  if (!Number.isInteger(input.places) || input.places < 1 || input.places > PLAN_MAX_PLACES) {
    errors.places = 'range';
  }
  return errors;
}

/** A request with no answer closes after 7 days. */
export function isExpired(member: PlanMember, now: Date): boolean {
  return (
    member.status === 'requested' &&
    addDays(member.requestedAt.slice(0, 10), JOIN_REQUEST_DAYS) <= now.toISOString().slice(0, 10)
  );
}

export function placesTaken(plan: TravelPlan): number {
  return plan.members.filter((m) => m.status === 'accepted').length;
}

export function isFull(plan: TravelPlan): boolean {
  return placesTaken(plan) >= plan.places;
}

/** Plans archive by themselves the day after they end. */
export function isArchived(plan: TravelPlan, today: string): boolean {
  return plan.endDate < today;
}

export type JoinState =
  | 'own'
  | 'cancelled'
  | 'archived'
  | 'accepted'
  | 'requested'
  | 'declined'
  | 'expired'
  | 'full'
  | 'open';

/** What she sees on a plan, in the order that matters. */
export function joinState(plan: TravelPlan, memberId: string, now: Date): JoinState {
  const today = now.toISOString().slice(0, 10);
  if (plan.posterId === memberId) return 'own';
  const mine = plan.members.find((m) => m.memberId === memberId);
  if (plan.cancelled) return 'cancelled';
  if (mine?.status === 'accepted') return isArchived(plan, today) ? 'archived' : 'accepted';
  if (isArchived(plan, today)) return 'archived';
  if (mine?.status === 'requested') return isExpired(mine, now) ? 'expired' : 'requested';
  if (mine?.status === 'declined' || mine?.status === 'removed') return 'declined';
  if (isFull(plan)) return 'full';
  return 'open';
}

/** Until a moderator approves it, a plan is only for its poster and the women already in it. */
export function maySeePlan(plan: TravelPlan, memberId: string, now: Date): boolean {
  if (plan.state === 'live' || plan.posterId === memberId) return true;
  const mine = plan.members.find((m) => m.memberId === memberId);
  if (mine?.status === 'accepted') return true;
  return plan.state === 'underReview' && mine?.status === 'requested' && !isExpired(mine, now);
}

/** She can approve members: the poster, or a co-host she chose. */
export function canManage(plan: TravelPlan, memberId: string): boolean {
  return (
    plan.posterId === memberId ||
    plan.members.some(
      (m) => m.memberId === memberId && m.status === 'accepted' && m.role === 'cohost',
    )
  );
}

export interface PlanFilters {
  from?: string;
  to?: string;
  after?: string;
  purpose?: string;
}

/** The feed: live plans on her route, starting on or after her date. */
export function matchesPlan(plan: TravelPlan, filters: PlanFilters, today: string): boolean {
  if (plan.state !== 'live' || plan.cancelled || isArchived(plan, today)) return false;
  if (plan.visibility === 'link') return false;
  const has = (cities: string[], city?: string) =>
    !city?.trim() || cities.some((c) => c.toLowerCase().includes(city.trim().toLowerCase()));
  // From matches any city she leaves from; To any city she goes to.
  if (!has(plan.route.slice(0, -1), filters.from)) return false;
  if (!has(plan.route.slice(1), filters.to)) return false;
  if (filters.after && plan.endDate < filters.after) return false;
  if (filters.purpose && filters.purpose !== plan.purpose) return false;
  return true;
}
