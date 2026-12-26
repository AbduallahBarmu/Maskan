import 'server-only';
import { formatAverage, type Rating } from '@/lib/member-stats';
import { getRatings, type Ratings } from './reviews';
import { canRequestToBook } from '@/lib/booking-rules';
import {
  canManage,
  isArchived,
  isExpired,
  joinState,
  matchesPlan,
  maySeePlan,
  placesTaken,
  validatePlan,
  type JoinState,
  type PlanErrors,
  type PlanFilters,
} from '@/lib/plan-rules';
import { planReviewText } from '@/lib/post-review';
import { isoDay } from '@/lib/stay-rules';
import type { Member, PublicProfile } from '@/types/member';
import type { PlanInput, PlanMember, TravelPlan } from '@/types/plan';
import { joinGroupThread, leaveGroupThread, postToGroup } from './chats';
import { adminStore } from '../store/admin';
import { planStore } from '../store/plans';
import { getPublicProfile } from './members';
import { hiddenAmong } from './admin/visibility';
import { memberMay } from './member-permissions';

/** Travel plans service: plans and their members, through the plan store. */

export interface PlanMemberView extends PlanMember {
  profile: PublicProfile;
  expired: boolean;
}

/** "4.5 from 2 companions · 3 past plans": only the parts there is data for. */
export function posterFacts(
  stats: PlanView['posterStats'],
  t: (key: 'rated' | 'pastPlans', values: Record<string, string | number>) => string,
): string[] {
  const { rating, pastPlans } = stats;
  return [
    ...(rating.average !== null
      ? [t('rated', { average: formatAverage(rating.average), count: rating.count })]
      : []),
    ...(pastPlans > 0 ? [t('pastPlans', { count: pastPlans })] : []),
  ];
}

export interface PlanView {
  plan: TravelPlan;
  poster: PublicProfile;
  state: JoinState;
  taken: number;
  canManage: boolean;
  /** For the group only: accepted companions, and for managers the requests too. */
  members: PlanMemberView[];
  /** Set once she is in the group. */
  threadId?: string;
  /** For the poster only: it was live and staff took it down. */
  takenDown: boolean;
  /** The poster's rating from companions and the plans she has finished. */
  posterStats: { rating: Rating; pastPlans: number };
}

/** What every plan view needs about its poster, read once per page. */
interface PosterStats {
  ratings: Ratings;
  plans: TravelPlan[];
}

async function posterStats(now: Date, plans?: TravelPlan[]): Promise<PosterStats> {
  const [ratings, all] = await Promise.all([getRatings(now), plans ?? planStore().all()]);
  return { ratings, plans: all };
}

function title(plan: TravelPlan): string {
  return plan.route.join(' → ');
}

async function view(
  plan: TravelPlan,
  viewerId: string,
  now: Date,
  stats: PosterStats,
): Promise<PlanView | null> {
  const poster = await getPublicProfile(plan.posterId, now);
  if (!poster) return null;
  const manage = canManage(plan, viewerId);
  const accepted = plan.members.filter((m) => m.status === 'accepted').map((m) => m.memberId);
  const inGroup = plan.posterId === viewerId || accepted.includes(viewerId);
  const members: PlanMemberView[] = [];
  for (const m of plan.members) {
    if (!(inGroup && m.status === 'accepted') && !(manage && m.status === 'requested')) continue;
    const profile = await getPublicProfile(m.memberId, now);
    if (!profile) continue;
    // What she wrote when she asked is for those who answer requests.
    const message = manage || m.memberId === viewerId ? m.message : '';
    members.push({ ...m, message, profile, expired: isExpired(m, now) });
  }
  const state = joinState(plan, viewerId, now);
  // The group chat opens once anyone is accepted.
  const threadId =
    inGroup && accepted.length > 0
      ? await joinGroupThread('plan', plan.id, `${title(plan)} plan`, [plan.posterId, ...accepted])
      : undefined;
  return {
    plan,
    poster,
    state,
    taken: placesTaken(plan),
    canManage: manage,
    members,
    threadId,
    takenDown:
      plan.posterId === viewerId &&
      plan.state === 'rejected' &&
      (await adminStore().takenDown('plan')).has(plan.id),
    posterStats: {
      rating: stats.ratings.about(plan.posterId, 'companion'),
      pastPlans: stats.plans.filter(
        (p) =>
          p.posterId === plan.posterId &&
          p.state === 'live' &&
          !p.cancelled &&
          p.endDate < isoDay(now),
      ).length,
    },
  };
}

export async function getPlans(
  viewerId: string,
  filters: PlanFilters,
  now: Date,
): Promise<PlanView[]> {
  const today = isoDay(now);
  const plans = await planStore().all();
  const gone = await hiddenAmong(plans.map((p) => p.posterId));
  const found = plans
    .filter((p) => matchesPlan(p, filters, today) && !gone.has(p.posterId))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const stats = await posterStats(now, plans);
  const views = await Promise.all(found.map((p) => view(p, viewerId, now, stats)));
  return views.filter((v): v is PlanView => v !== null);
}

/** Plans she posted or is in, for "Your plans". */
export async function getMyPlans(viewerId: string, now: Date): Promise<PlanView[]> {
  const mine = (await planStore().forMember(viewerId)).filter(
    (p) =>
      p.posterId === viewerId ||
      (maySeePlan(p, viewerId, now) &&
        p.members.some(
          (m) => m.memberId === viewerId && (m.status === 'accepted' || m.status === 'requested'),
        )),
  );
  const stats = await posterStats(now);
  const views = await Promise.all(mine.map((p) => view(p, viewerId, now, stats)));
  return views.filter((v): v is PlanView => v !== null);
}

export async function getPlan(viewerId: string, id: string, now: Date): Promise<PlanView | null> {
  const plan = await planStore().get(id);
  if (!plan || !maySeePlan(plan, viewerId, now)) return null;
  return view(plan, viewerId, now, await posterStats(now));
}

export type PostResult =
  | { ok: true; id: string }
  | { ok: false; reason: 'notVerified' | 'turnedOff' }
  | { ok: false; reason: 'invalid'; errors: PlanErrors };

/** Keeps ids unique when two are made in the same millisecond. */
let created = 0;

/** Every plan waits for a moderator before other women see it. */
export async function postPlan(member: Member, input: PlanInput, now: Date): Promise<PostResult> {
  if (!canRequestToBook(member)) return { ok: false, reason: 'notVerified' };
  if (!(await memberMay(member, 'postTrips'))) return { ok: false, reason: 'turnedOff' };
  const route = input.route.map((c) => c.trim()).filter(Boolean);
  const clean = { ...input, route, description: input.description.trim() };
  const errors = validatePlan(clean, isoDay(now));
  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
  const id = `plan-${now.getTime().toString(36)}-${++created}`;
  await planStore().insert({
    id,
    posterId: member.id,
    route,
    startDate: clean.startDate,
    endDate: clean.endDate,
    purpose: clean.purpose!,
    transport: clean.transport!,
    companions: clean.companions,
    meetups: clean.meetups,
    description: clean.description,
    visibility: clean.visibility,
    places: clean.places,
    state: 'underReview',
    members: [],
    createdAt: now.toISOString(),
  });
  return { ok: true, id };
}

export type PlanChange =
  { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' | 'notVerified' | 'turnedOff' };

export async function askToJoin(
  member: Member,
  id: string,
  message: string,
  now: Date,
): Promise<PlanChange> {
  const plan = await planStore().get(id);
  if (!plan || plan.state !== 'live') return { ok: false, reason: 'notFound' };
  if (!canRequestToBook(member)) return { ok: false, reason: 'notVerified' };
  if (!(await memberMay(member, 'joinTrips'))) return { ok: false, reason: 'turnedOff' };
  const state = joinState(plan, member.id, now);
  // A request that closed after 7 days can be sent again.
  if (state !== 'open' && state !== 'expired') return { ok: false, reason: 'notAllowed' };
  plan.members = plan.members.filter((m) => m.memberId !== member.id);
  plan.members.push({
    memberId: member.id,
    status: 'requested',
    role: 'member',
    message: message.trim(),
    requestedAt: now.toISOString(),
  });
  await planStore().save(plan);
  return { ok: true };
}

/** Accept opens the group chat for her; decline tells her plainly, without a reason. */
export async function answerJoin(
  managerId: string,
  id: string,
  memberId: string,
  answer: 'accept' | 'decline',
  now: Date,
): Promise<PlanChange> {
  const plan = await planStore().get(id);
  if (!plan) return { ok: false, reason: 'notFound' };
  const request = plan.members.find((m) => m.memberId === memberId && m.status === 'requested');
  if (!canManage(plan, managerId) || !request || isExpired(request, now)) {
    return { ok: false, reason: 'notAllowed' };
  }
  if (answer === 'decline') {
    request.status = 'declined';
    await planStore().save(plan);
    return { ok: true };
  }
  // Nobody new gets in until a moderator approves it.
  if (plan.state !== 'live') return { ok: false, reason: 'notAllowed' };
  if (placesTaken(plan) >= plan.places) return { ok: false, reason: 'notAllowed' };
  request.status = 'accepted';
  await planStore().save(plan);
  const accepted = plan.members.filter((m) => m.status === 'accepted').map((m) => m.memberId);
  await joinGroupThread('plan', plan.id, `${title(plan)} plan`, [plan.posterId, ...accepted]);
  return { ok: true };
}

/** Only the poster chooses co-hosts. */
export async function setCohost(
  posterId: string,
  id: string,
  memberId: string,
  cohost: boolean,
): Promise<PlanChange> {
  const plan = await planStore().get(id);
  const member = plan?.members.find((m) => m.memberId === memberId && m.status === 'accepted');
  if (!plan || !member) return { ok: false, reason: 'notFound' };
  if (plan.posterId !== posterId) return { ok: false, reason: 'notAllowed' };
  member.role = cohost ? 'cohost' : 'member';
  await planStore().save(plan);
  return { ok: true };
}

export async function removeMember(
  managerId: string,
  id: string,
  memberId: string,
): Promise<PlanChange> {
  const plan = await planStore().get(id);
  const member = plan?.members.find((m) => m.memberId === memberId && m.status === 'accepted');
  if (!plan || !member) return { ok: false, reason: 'notFound' };
  // A co-host may not remove the poster or another co-host.
  const isPoster = plan.posterId === managerId;
  if (!canManage(plan, managerId) || (!isPoster && member.role === 'cohost')) {
    return { ok: false, reason: 'notAllowed' };
  }
  member.status = 'removed';
  await planStore().save(plan);
  await leaveGroupThread('plan', plan.id, memberId);
  return { ok: true };
}

/** She leaves; the others are told in the group chat. */
export async function leavePlan(member: Member, id: string, now: Date): Promise<PlanChange> {
  const plan = await planStore().get(id);
  const mine = plan?.members.find((m) => m.memberId === member.id && m.status === 'accepted');
  if (!plan || !mine) return { ok: false, reason: 'notFound' };
  mine.status = 'left';
  await planStore().save(plan);
  await postToGroup('plan', plan.id, member.id, `${member.firstName} left the plan.`, now);
  await leaveGroupThread('plan', plan.id, member.id);
  return { ok: true };
}

/** She posted it, and it is not cancelled, refused or over. */
function canEdit(plan: TravelPlan, memberId: string, now: Date): boolean {
  return (
    plan.posterId === memberId &&
    plan.state !== 'rejected' &&
    !plan.cancelled &&
    !isArchived(plan, isoDay(now))
  );
}

/** Her plan as the form shows it, if she posted it and it has not ended. */
export async function getPlanToEdit(
  posterId: string,
  id: string,
  now: Date,
): Promise<PlanInput | null> {
  const plan = await planStore().get(id);
  if (!plan || !canEdit(plan, posterId, now)) {
    return null;
  }
  return {
    route: [...plan.route],
    startDate: plan.startDate,
    endDate: plan.endDate,
    purpose: plan.purpose,
    transport: plan.transport,
    companions: plan.companions,
    meetups: plan.meetups,
    description: plan.description,
    visibility: plan.visibility,
    places: plan.places,
  };
}

export type EditResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'notAllowed' }
  | { ok: false; reason: 'invalid'; errors: PlanErrors };

/**
 * The poster changes her plan while it is still to come; the group is told in its chat. A
 * new route or description goes back to a moderator.
 */
export async function editPlan(
  posterId: string,
  id: string,
  input: PlanInput,
  now: Date,
): Promise<EditResult> {
  const plan = await planStore().get(id);
  if (!plan) return { ok: false, reason: 'notFound' };
  if (!canEdit(plan, posterId, now)) return { ok: false, reason: 'notAllowed' };
  const route = input.route.map((c) => c.trim()).filter(Boolean);
  const clean = { ...input, route, description: input.description.trim() };
  const errors = validatePlan(clean, isoDay(now));
  // A plan already under way keeps its start date.
  if (errors.startDate === 'past' && clean.startDate === plan.startDate) delete errors.startDate;
  // She cannot make fewer places than women already with her.
  const accepted = plan.members.filter((m) => m.status === 'accepted').length;
  if (clean.places < accepted) errors.places = 'belowAccepted';
  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
  const datesOrRouteChanged =
    clean.startDate !== plan.startDate ||
    clean.endDate !== plan.endDate ||
    clean.route.join('|') !== plan.route.join('|');
  if (planReviewText(clean) !== planReviewText(plan)) plan.state = 'underReview';
  Object.assign(plan, {
    route,
    startDate: clean.startDate,
    endDate: clean.endDate,
    purpose: clean.purpose!,
    transport: clean.transport!,
    companions: clean.companions,
    meetups: clean.meetups,
    description: clean.description,
    visibility: clean.visibility,
    places: clean.places,
  });
  await planStore().save(plan);
  if (datesOrRouteChanged) {
    await postToGroup(
      'plan',
      plan.id,
      posterId,
      `I changed the plan: ${route.join(' → ')}, ${clean.startDate} to ${clean.endDate}.`,
      now,
    );
  }
  return { ok: true };
}

export async function cancelPlan(posterId: string, id: string, now: Date): Promise<PlanChange> {
  const plan = await planStore().get(id);
  if (!plan) return { ok: false, reason: 'notFound' };
  if (plan.posterId !== posterId || plan.cancelled || plan.state === 'rejected')
    return { ok: false, reason: 'notAllowed' };
  plan.cancelled = true;
  await planStore().save(plan);
  await postToGroup('plan', plan.id, posterId, 'I cancelled the plan. Thank you all.', now);
  return { ok: true };
}
