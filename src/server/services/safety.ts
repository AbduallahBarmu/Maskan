import 'server-only';
import { isShareOpen } from '@/lib/safety-rules';
import type { TripShare } from '@/types/safety';
import type { StayStatus } from '@/types/stay';
import { planStore } from '../store/plans';
import { safetyStore } from '../store/safety';
import { listingStore } from '../store/listings';
import { memberStore } from '../store/members';
import { stayStore } from '../store/stays';

/** Stays that can be shared: still to come. */
const LIVE: StayStatus[] = ['requested', 'question', 'confirmed'];

/**
 * Trip Share (Stage 1.7): a view-only link she copies and sends herself. It shows the city,
 * dates, the host's first name or the companions, and whether she has arrived. Never the
 * address.
 */

/** A trip she can share: her stay (asked for or confirmed), or a plan she posted or is in. */
async function ownTrip(
  memberId: string,
  kind: TripShare['kind'],
  subjectId: string,
): Promise<{ endDate: string } | null> {
  if (kind === 'stay') {
    const stay = await stayStore().get(subjectId);
    return stay && stay.guestId === memberId && LIVE.includes(stay.status)
      ? { endDate: stay.checkOut }
      : null;
  }
  const found = await planStore().get(subjectId);
  const plan = found && !found.cancelled ? found : undefined;
  const inPlan =
    plan &&
    (plan.posterId === memberId ||
      plan.members.some((m) => m.memberId === memberId && m.status === 'accepted'));
  // A new plan can be shared once a moderator approves it; one she is on stays shared.
  const goesAhead =
    plan &&
    (plan.state === 'live' ||
      (plan.state === 'underReview' &&
        (plan.members.some((m) => m.status === 'accepted') ||
          (await openShare(memberId, kind, subjectId)) !== null)));
  return inPlan && goesAhead ? { endDate: plan.endDate } : null;
}

/** Her link to this trip that is still open, if any. */
async function openShare(
  memberId: string,
  kind: TripShare['kind'],
  subjectId: string,
): Promise<TripShare | null> {
  const mine = await safetyStore().shares(memberId);
  return mine.find((s) => s.kind === kind && s.subjectId === subjectId && !s.stoppedAt) ?? null;
}

export interface ShareState {
  /** Can share: a trip of hers that has not ended. */
  canShare: boolean;
  share: TripShare | null;
}

export async function getShareState(
  memberId: string,
  kind: TripShare['kind'],
  subjectId: string,
  now: Date,
): Promise<ShareState> {
  const trip = await ownTrip(memberId, kind, subjectId);
  const share = await openShare(memberId, kind, subjectId);
  return {
    canShare: !!trip && isShareOpen(trip.endDate, false, now),
    share,
  };
}

export type ShareResult = { ok: true; token: string } | { ok: false; reason: 'notFound' };

export async function startShare(
  memberId: string,
  kind: TripShare['kind'],
  subjectId: string,
  now: Date,
): Promise<ShareResult> {
  const state = await getShareState(memberId, kind, subjectId, now);
  if (!state.canShare) return { ok: false, reason: 'notFound' };
  if (state.share) return { ok: true, token: state.share.token };
  const token = `tsh-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  await safetyStore().addShare({ token, memberId, kind, subjectId, createdAt: now.toISOString() });
  if (kind === 'stay') await stayStore().update(subjectId, { shareWithContacts: true });
  return { ok: true, token };
}

export async function stopShare(
  memberId: string,
  kind: TripShare['kind'],
  subjectId: string,
  now: Date,
): Promise<{ ok: boolean }> {
  const share = await openShare(memberId, kind, subjectId);
  if (!share) return { ok: false };
  await safetyStore().stopShare(share.token, now.toISOString());
  if (kind === 'stay' && (await stayStore().get(subjectId))) {
    await stayStore().update(subjectId, { shareWithContacts: false });
  }
  return { ok: true };
}

/** What the link shows. Only first names, the city and dates: never an address. */
export interface SharedTrip {
  open: boolean;
  firstName: string;
  kind: TripShare['kind'];
  /** City, or the route of a plan. */
  place: string;
  startDate: string;
  endDate: string;
  /** Stays: the host's first name. Plans: the companions' first names. */
  with: string[];
  arrivedAt?: string;
}

export async function getSharedTrip(token: string, now: Date): Promise<SharedTrip | null> {
  const share = await safetyStore().share(token);
  if (!share) return null;
  const firstName = (await memberStore().get(share.memberId))?.firstName ?? '';
  if (share.kind === 'stay') {
    const stay = await stayStore().get(share.subjectId);
    const listing = stay && (await listingStore().get(stay.listingId))?.listing;
    if (!stay || !listing) return null;
    return {
      open: LIVE.includes(stay.status) && isShareOpen(stay.checkOut, !!share.stoppedAt, now),
      firstName,
      kind: 'stay',
      place: listing.city,
      startDate: stay.checkIn,
      endDate: stay.checkOut,
      with: [listing.host.firstName],
      arrivedAt: stay.arrivedAt,
    };
  }
  const plan = await planStore().get(share.subjectId);
  if (!plan) return null;
  const otherIds = [
    plan.posterId,
    ...plan.members.filter((m) => m.status === 'accepted').map((m) => m.memberId),
  ].filter((id) => id !== share.memberId);
  const found = await memberStore().getMany(otherIds);
  const others = otherIds.map((id) => found.get(id)?.firstName ?? '');
  return {
    open:
      !plan.cancelled &&
      plan.state !== 'rejected' &&
      isShareOpen(plan.endDate, !!share.stoppedAt, now),
    firstName,
    kind: 'plan',
    place: plan.route.join(' → '),
    startDate: plan.startDate,
    endDate: plan.endDate,
    with: others,
  };
}
