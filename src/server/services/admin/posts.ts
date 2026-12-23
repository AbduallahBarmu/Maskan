import 'server-only';
import { eventReviewText, planReviewText } from '@/lib/post-review';
import { isoDay } from '@/lib/stay-rules';
import type { PostKind, StaffMember, Takedown } from '@/types/admin';
import type { MaskanEvent } from '@/types/event';
import type { TravelPlan } from '@/types/plan';
import type { Report } from '@/types/report';
import { adminStore } from '../../store/admin';
import { eventStore } from '../../store/events';
import { planStore } from '../../store/plans';
import { reportStore } from '../../store/reports';
import { getDecisionAppeal } from '../reports';
import { notify } from '../notices';
import { audit, madeByAdmin, memberNames, namesReporter, may } from './core';
import { workedByOther } from './ownership';
import { endCase } from './reports';
import { hiddenAmong } from './visibility';

/**
 * Trips and events: every new one waits for a person, and a live one can be taken down and
 * restored. Staff never change a member's words. A post taken down is stored as rejected, so
 * its owner reads why and can appeal; the takedown record tells the two apart.
 */

export type PostStatus = 'waiting' | 'live' | 'over' | 'rejected' | 'takenDown' | 'cancelled';
/** The page's sections. */
export type PostTab = 'waiting' | 'live' | 'refused';

type Post = { kind: 'plan'; plan: TravelPlan } | { kind: 'event'; event: MaskanEvent };

export interface PostRow {
  kind: PostKind;
  id: string;
  title: string;
  ownerId: string;
  ownerName: string;
  /** First and last day; the same for an event. */
  from: string;
  to: string;
  createdAt: string;
  status: PostStatus;
  /** Reports about it nobody has closed yet. */
  reports: Report[];
  /** Who rejected it or took it down, and why. */
  decision?: { by: string; reason: string; at?: string };
}

export const postHref = (kind: PostKind, id: string) => `/admin/posts/${kind}/${id}`;

function idOf(post: Post): string {
  return post.kind === 'plan' ? post.plan.id : post.event.id;
}

function titleOf(post: Post): string {
  return post.kind === 'plan' ? post.plan.route.join(' → ') : post.event.title;
}

function ownerOf(post: Post): string {
  return post.kind === 'plan' ? post.plan.posterId : post.event.organizerId;
}

/** The owner reads in her account what staff did to it, with the reason if it has one. */
function tellOwner(
  by: StaffMember,
  post: Post,
  kind: 'takenDown' | 'restored' | 'linkOnly',
  now: Date,
  text?: string,
) {
  const { id } = post.kind === 'plan' ? post.plan : post.event;
  return notify(
    ownerOf(post),
    { kind, by: by.id, text, title: titleOf(post), subject: { kind: post.kind, id } },
    now,
  );
}

function lastDay(post: Post): string {
  return post.kind === 'plan' ? post.plan.endDate : post.event.date;
}

/** Before takedowns had a reason, a plan taken down was only marked cancelled. */
function takenDownBefore(post: Post, takedown: Takedown | undefined): boolean {
  return post.kind === 'plan' && !!takedown && !!post.plan.cancelled && post.plan.state === 'live';
}

function statusOf(post: Post, takedown: Takedown | undefined, today: string): PostStatus {
  if (takenDownBefore(post, takedown)) return 'takenDown';
  if (post.kind === 'plan' && post.plan.cancelled) return 'cancelled';
  const state = post.kind === 'plan' ? post.plan.state : post.event.state;
  switch (state) {
    case 'underReview':
      return 'waiting';
    case 'rejected':
      return takedown ? 'takenDown' : 'rejected';
    case 'cancelled':
      return 'cancelled';
    case 'finished':
      return 'over';
    case 'live':
      return lastDay(post) < today ? 'over' : 'live';
  }
}

function openReports(reports: Report[], kind: PostKind, id: string): Report[] {
  return reports.filter(
    (r) =>
      (r.status === 'open' || r.status === 'investigating') &&
      (kind === 'plan'
        ? r.target.kind === 'plan' && r.target.planId === id
        : r.target.kind === 'event' && r.target.eventId === id),
  );
}

function rowOf(
  post: Post,
  takedown: Takedown | undefined,
  reports: Report[],
  nameOf: (id: string) => string,
  now: Date,
): PostRow {
  const status = statusOf(post, takedown, isoDay(now));
  const { rejectedBy, rejectionReason } = post.kind === 'plan' ? post.plan : post.event;
  return {
    kind: post.kind,
    id: idOf(post),
    title: titleOf(post),
    ownerId: ownerOf(post),
    ownerName: nameOf(ownerOf(post)),
    from: post.kind === 'plan' ? post.plan.startDate : post.event.date,
    to: lastDay(post),
    createdAt: post.kind === 'plan' ? post.plan.createdAt : post.event.createdAt,
    status,
    reports: openReports(reports, post.kind, idOf(post)),
    decision:
      status === 'takenDown'
        ? takedown
        : status === 'rejected' && rejectedBy
          ? { by: rejectedBy, reason: rejectionReason ?? '' }
          : undefined,
  };
}

/** Waiting: oldest first. Live: reported first, then soonest. Refused: newest first. */
const TABS: Record<
  PostTab,
  { keep: (r: PostRow) => boolean; order: (a: PostRow, b: PostRow) => number }
> = {
  waiting: {
    keep: (r) => r.status === 'waiting',
    order: (a, b) => a.createdAt.localeCompare(b.createdAt),
  },
  live: {
    // One that is over still needs an answer when it was reported.
    keep: (r) => r.status === 'live' || (r.status === 'over' && r.reports.length > 0),
    order: (a, b) => b.reports.length - a.reports.length || a.from.localeCompare(b.from),
  },
  refused: {
    keep: (r) => r.status === 'rejected' || r.status === 'takenDown',
    order: (a, b) => (b.decision?.at ?? b.createdAt).localeCompare(a.decision?.at ?? a.createdAt),
  },
};

export async function getPosts(tab: PostTab, now: Date): Promise<PostRow[]> {
  const [plans, events, reports, plansDown, eventsDown] = await Promise.all([
    planStore().all(),
    eventStore().all(),
    reportStore().all(),
    adminStore().takenDown('plan'),
    adminStore().takenDown('event'),
  ]);
  const posts: Post[] = [
    ...plans.map((plan) => ({ kind: 'plan' as const, plan })),
    ...events.map((event) => ({ kind: 'event' as const, event })),
  ];
  const owners = posts.map(ownerOf);
  const [nameOf, hidden] = await Promise.all([memberNames(owners), hiddenAmong(owners)]);
  return (
    posts
      .map((p) =>
        rowOf(p, (p.kind === 'plan' ? plansDown : eventsDown).get(idOf(p)), reports, nameOf, now),
      )
      .filter((r) => TABS[tab].keep(r) && !(tab === 'live' && hidden.has(r.ownerId)))
      // Then by id: a table's pages never repeat or skip a row.
      .sort((a, b) => TABS[tab].order(a, b) || a.id.localeCompare(b.id))
  );
}

async function findPost(kind: PostKind, id: string): Promise<Post | null> {
  if (kind === 'plan') {
    const plan = await planStore().get(id);
    return plan ? { kind, plan } : null;
  }
  const event = await eventStore().get(id);
  return event ? { kind, event } : null;
}

export type RestoreBlock = 'adminTakedown' | 'appealed';

/** An admin's takedown is undone by an admin; one she appealed is settled by the appeal. */
async function restoreBlock(
  by: StaffMember,
  post: Post,
  takedown: Takedown,
): Promise<RestoreBlock | undefined> {
  if (!(await may(by, 'undoAdminTakedown')) && (await madeByAdmin(takedown.by))) {
    return 'adminTakedown';
  }
  return (await getDecisionAppeal(ownerOf(post), post.kind, idOf(post))) ? 'appealed' : undefined;
}

export type PostView = PostRow &
  Post & {
    /** What a moderator reads before deciding; sent back to spot a change. */
    seen: string;
    /** Why this staff member may not restore it, if so. */
    restoreBlocked?: RestoreBlock;
  };

export async function getPost(
  by: StaffMember,
  kind: PostKind,
  id: string,
  now: Date,
): Promise<PostView | null> {
  const post = await findPost(kind, id);
  if (!post) return null;
  const takedown = (await adminStore().takenDown(kind)).get(id);
  const nameOf = await memberNames([ownerOf(post)]);
  const row = rowOf(post, takedown, await reportStore().all(), nameOf, now);
  return {
    ...row,
    ...post,
    seen: post.kind === 'plan' ? planReviewText(post.plan) : eventReviewText(post.event),
    restoreBlocked:
      row.status === 'takenDown' && takedown ? await restoreBlock(by, post, takedown) : undefined,
  };
}

export type PostResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'notFound'
        | 'notAllowed'
        | 'invalid'
        | 'changed'
        | 'noReports'
        | 'namesReporter'
        | 'owned'
        | RestoreBlock;
    };

function save(post: Post): Promise<void> {
  return post.kind === 'plan' ? planStore().save(post.plan) : eventStore().save(post.event);
}

/** Refused, with the words she reads: she can appeal, and someone else answers. */
function refuse(post: Post, by: StaffMember, reason: string) {
  const target = post.kind === 'plan' ? post.plan : post.event;
  target.state = 'rejected';
  target.rejectionReason = reason;
  target.rejectedBy = by.id;
}

/** A colleague works on a report about it: deciding here would close her case. */
async function reportsWithOther(by: StaffMember, post: Post): Promise<boolean> {
  const open = openReports(await reportStore().all(), post.kind, idOf(post));
  return workedByOther(
    by,
    open.map((r) => r.id),
  );
}

async function closeReports(
  by: StaffMember,
  post: Post,
  outcome: 'actionTaken' | 'noRuleBroken',
  now: Date,
) {
  for (const r of openReports(await reportStore().all(), post.kind, idOf(post))) {
    await endCase(by, r.id, outcome, now);
  }
}

/**
 * Every new trip and event waits for a person (D-18). `seen` is what she read: if the owner
 * changed it since, she reads it again before deciding.
 */
async function review(
  by: StaffMember,
  kind: PostKind,
  id: string,
  approve: boolean,
  reason: string,
  now: Date,
  seen?: string,
): Promise<PostResult> {
  if (!(await may(by, 'posts'))) return { ok: false, reason: 'notAllowed' };
  const post = await findPost(kind, id);
  if (!post || statusOf(post, undefined, isoDay(now)) !== 'waiting') {
    return { ok: false, reason: 'notFound' };
  }
  const text = post.kind === 'plan' ? planReviewText(post.plan) : eventReviewText(post.event);
  if (seen !== undefined && seen !== text) return { ok: false, reason: 'changed' };
  if (!approve && !reason.trim()) return { ok: false, reason: 'invalid' };
  if (approve) (post.kind === 'plan' ? post.plan : post.event).state = 'live';
  else refuse(post, by, reason.trim());
  await save(post);
  const action = approve
    ? kind === 'plan'
      ? 'approvedPlan'
      : 'approvedEvent'
    : kind === 'plan'
      ? 'rejectedPlan'
      : 'rejectedEvent';
  await audit(by.id, action, titleOf(post), approve ? undefined : reason, now, { kind, id });
  return { ok: true };
}

export function decideEvent(
  by: StaffMember,
  id: string,
  approve: boolean,
  reason: string,
  now: Date,
  seen?: string,
): Promise<PostResult> {
  return review(by, 'event', id, approve, reason, now, seen);
}

export function reviewPlan(
  by: StaffMember,
  id: string,
  approve: boolean,
  reason: string,
  now: Date,
  seen?: string,
): Promise<PostResult> {
  return review(by, 'plan', id, approve, reason, now, seen);
}

/** A live post, or one that is over but still shown; what the actions below work on. */
async function findShown(kind: PostKind, id: string, now: Date): Promise<Post | null> {
  const post = await findPost(kind, id);
  if (!post) return null;
  const status = statusOf(post, undefined, isoDay(now));
  const finished = post.kind === 'event' && post.event.state === 'finished';
  return status === 'live' || (status === 'over' && !finished) ? post : null;
}

/** Hides a live post, with a reason she reads, and closes the reports about it. */
export async function takeDownPost(
  by: StaffMember,
  kind: PostKind,
  id: string,
  reason: string,
  now: Date,
): Promise<PostResult> {
  if (!(await may(by, 'posts'))) return { ok: false, reason: 'notAllowed' };
  const post = await findShown(kind, id, now);
  if (!post) return { ok: false, reason: 'notFound' };
  if (await reportsWithOther(by, post)) return { ok: false, reason: 'owned' };
  const why = reason.trim().slice(0, 500);
  if (!why) return { ok: false, reason: 'invalid' };
  if (await namesReporter(ownerOf(post), why)) return { ok: false, reason: 'namesReporter' };
  await adminStore().takeDown(kind, id, { by: by.id, at: now.toISOString(), reason: why });
  refuse(post, by, why);
  await save(post);
  await tellOwner(by, post, 'takenDown', now, why);
  await audit(
    by.id,
    kind === 'plan' ? 'planTakenDown' : 'eventTakenDown',
    titleOf(post),
    why,
    now,
    { kind, id },
  );
  await closeReports(by, post, 'actionTaken', now);
  return { ok: true };
}

/** Puts a post that was taken down back as it was. The reason is for the audit log. */
export async function restorePost(
  by: StaffMember,
  kind: PostKind,
  id: string,
  reason: string,
  now: Date,
): Promise<PostResult> {
  if (!(await may(by, 'posts'))) return { ok: false, reason: 'notAllowed' };
  const post = await findPost(kind, id);
  const takedown = (await adminStore().takenDown(kind)).get(id);
  if (!post || !takedown || statusOf(post, takedown, isoDay(now)) !== 'takenDown') {
    return { ok: false, reason: 'notFound' };
  }
  const blocked = await restoreBlock(by, post, takedown);
  if (blocked) return { ok: false, reason: blocked };
  if (!reason.trim()) return { ok: false, reason: 'invalid' };
  if (post.kind === 'plan') delete post.plan.cancelled;
  const target = post.kind === 'plan' ? post.plan : post.event;
  target.state = 'live';
  delete target.rejectionReason;
  delete target.rejectedBy;
  await save(post);
  await adminStore().endTakedown(kind, id);
  await tellOwner(by, post, 'restored', now);
  await audit(
    by.id,
    kind === 'plan' ? 'planRestored' : 'eventRestored',
    titleOf(post),
    reason,
    now,
    { kind, id },
  );
  return { ok: true };
}

/** The reports about it are closed: no rule was broken, and it stays as it is. */
export async function keepPost(
  by: StaffMember,
  kind: PostKind,
  id: string,
  now: Date,
): Promise<PostResult> {
  if (!(await may(by, 'posts'))) return { ok: false, reason: 'notAllowed' };
  const post = await findPost(kind, id);
  if (!post) return { ok: false, reason: 'notFound' };
  if (openReports(await reportStore().all(), kind, id).length === 0) {
    return { ok: false, reason: 'noReports' };
  }
  if (await reportsWithOther(by, post)) return { ok: false, reason: 'owned' };
  await audit(
    by.id,
    kind === 'plan' ? 'planKept' : 'eventKept',
    titleOf(post),
    'No rule broken',
    now,
    { kind, id },
  );
  await closeReports(by, post, 'noRuleBroken', now);
  return { ok: true };
}

/** A trip shown only to women with its link, instead of taking it down. */
export async function makePlanPrivate(by: StaffMember, id: string, now: Date): Promise<PostResult> {
  if (!(await may(by, 'posts'))) return { ok: false, reason: 'notAllowed' };
  const post = await findShown('plan', id, now);
  if (!post || post.kind !== 'plan') return { ok: false, reason: 'notFound' };
  if (await reportsWithOther(by, post)) return { ok: false, reason: 'owned' };
  const already = post.plan.visibility === 'link';
  post.plan.visibility = 'link';
  await save(post);
  if (!already) await tellOwner(by, post, 'linkOnly', now);
  await audit(by.id, 'planPrivate', titleOf(post), undefined, now, { kind: 'plan', id });
  await closeReports(by, post, 'actionTaken', now);
  return { ok: true };
}
