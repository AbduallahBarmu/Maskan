import 'server-only';
import { removeDroppedPhotos } from '../photos';
import type {
  AccountDecision,
  AppealDecision,
  PostKind,
  StaffMember,
  Takedown,
} from '@/types/admin';
import type { Appeal } from '@/types/report';
import { adminStore } from '../../store/admin';
import type { MaskanEvent } from '@/types/event';
import type { TravelPlan } from '@/types/plan';
import type { HostListing } from '@/types/hosting';
import type { Report } from '@/types/report';
import { eventStore } from '../../store/events';
import { planStore } from '../../store/plans';
import { reportStore } from '../../store/reports';
import { listingStore } from '../../store/listings';
import { reviewStore } from '../../store/reviews';
import { getAllHostListings } from '../listings';
import { notify } from '../notices';
import { getReviewViews, type ReviewView } from '../reviews';
import { endHold, reverseBan } from './accounts';
import { audit, memberName, memberNames, may, powersOf, type Powers } from './core';
import { postHref } from './posts';
import { putBackReview, reviewLabel } from './reviews';

/**
 * Appeals against a hold, a ban, a rejected listing, event or plan, or a removed review,
 * answered within 7 days.
 * A different person from the one who decided must answer; reversing a ban, or a hold
 * an admin made, needs an admin.
 */

export interface AppealView {
  appeal: Appeal;
  name: string;
  /** Who made the decision she appeals, and why. */
  original?: { by: string; reason: string };
  /** The rejected listing, event or plan, or the removed review, for those appeals. */
  subject?: { title: string; href: string };
  evidence: number;
  /** Why this staff member may not decide it, if so. */
  blocked?: 'sameStaff' | 'supervisor' | 'adminHold' | 'adminTakedown';
  /** The trip or event was live and taken down, not refused when it was new. */
  takenDown: boolean;
}

/** What appeals are about, read once per request. */
interface Subjects {
  hostListings: HostListing[];
  events: MaskanEvent[];
  plans: TravelPlan[];
  /** Reviews members appealed about, and who removed each and why, by review id. */
  reviews: Map<string, ReviewView>;
  removals: Map<string, Takedown>;
  reports: Report[];
  holds: Map<string, AccountDecision>;
  bans: Map<string, AccountDecision>;
  /** Trips and events taken down, by id. */
  takenDown: Record<PostKind, Map<string, Takedown>>;
  /** Ids of the admins on the staff list. */
  admins: Set<string>;
}

async function loadSubjects(appeals: Appeal[], now: Date): Promise<Subjects> {
  const reviewIds = new Set(appeals.filter((a) => a.about === 'review').map((a) => a.subjectId));
  const [views, stored] =
    reviewIds.size > 0
      ? await Promise.all([getReviewViews((r) => reviewIds.has(r.id), now), reviewStore().all()])
      : [[], []];
  const [hostListings, events, plans, reports, holds, bans, staff, plan, event] = await Promise.all(
    [
      getAllHostListings(),
      eventStore().all(),
      planStore().all(),
      reportStore().all(),
      adminStore().decisions('hold'),
      adminStore().decisions('ban'),
      adminStore().everyStaff(),
      adminStore().takenDown('plan'),
      adminStore().takenDown('event'),
    ],
  );
  const admins = new Set(staff.filter((s) => s.role !== 'moderator').map((s) => s.id));
  return {
    hostListings,
    events,
    plans,
    reviews: new Map(views.map((v) => [v.review.id, v])),
    removals: new Map(stored.flatMap((r) => (r.removal ? [[r.id, r.removal] as const] : []))),
    reports,
    holds,
    bans,
    admins,
    takenDown: { plan, event },
  };
}

function originalOf(
  appeal: Appeal,
  { hostListings, events, plans, holds, bans, removals }: Subjects,
): AppealView['original'] {
  switch (appeal.about) {
    case 'banned':
    case 'onHold': {
      const d = (appeal.about === 'banned' ? bans : holds).get(appeal.memberId);
      return d && { by: d.by, reason: d.reason };
    }
    case 'listing': {
      const l = hostListings.find((x) => x.id === appeal.subjectId);
      return l?.rejectedBy ? { by: l.rejectedBy, reason: l.rejectionReason ?? '' } : undefined;
    }
    case 'event': {
      const e = events.find((x) => x.id === appeal.subjectId);
      return e?.rejectedBy ? { by: e.rejectedBy, reason: e.rejectionReason ?? '' } : undefined;
    }
    case 'plan': {
      const p = plans.find((x) => x.id === appeal.subjectId);
      return p?.rejectedBy ? { by: p.rejectedBy, reason: p.rejectionReason ?? '' } : undefined;
    }
    case 'review': {
      const r = removals.get(appeal.subjectId ?? '');
      return r && { by: r.by, reason: r.reason };
    }
  }
}

function subjectOf(
  appeal: Appeal,
  { hostListings, events, plans, reviews }: Subjects,
): AppealView['subject'] {
  if (appeal.about === 'listing') {
    const l = hostListings.find((x) => x.id === appeal.subjectId);
    return l && { title: l.draft.title, href: `/admin/listings/${l.id}` };
  }
  if (appeal.about === 'event') {
    const e = events.find((x) => x.id === appeal.subjectId);
    return e && { title: e.title, href: postHref('event', e.id) };
  }
  if (appeal.about === 'plan') {
    const p = plans.find((x) => x.id === appeal.subjectId);
    return p && { title: p.route.join(' → '), href: postHref('plan', p.id) };
  }
  if (appeal.about === 'review') {
    const v = reviews.get(appeal.subjectId ?? '');
    return v && { title: reviewLabel(v), href: `/admin/reviews/${v.review.id}` };
  }
  return undefined;
}

function view(
  by: StaffMember,
  can: Powers,
  appeal: Appeal,
  name: string,
  subjects: Subjects,
): AppealView {
  const original = originalOf(appeal, subjects);
  const takenDown =
    (appeal.about === 'plan' || appeal.about === 'event') &&
    subjects.takenDown[appeal.about].has(appeal.subjectId ?? '');
  let blocked: AppealView['blocked'];
  if (original?.by === by.id) blocked = 'sameStaff';
  else if (appeal.about === 'banned' && !can('reverseBan')) blocked = 'supervisor';
  else if (
    appeal.about === 'onHold' &&
    original &&
    subjects.admins.has(original.by) &&
    !can('liftAdminHold')
  )
    blocked = 'adminHold';
  else if (
    (takenDown || appeal.about === 'review') &&
    original &&
    subjects.admins.has(original.by) &&
    !can('undoAdminTakedown')
  )
    blocked = 'adminTakedown';
  return {
    appeal,
    name,
    original,
    subject: subjectOf(appeal, subjects),
    evidence: subjects.reports.filter((r) => r.subjectId === appeal.memberId).length,
    blocked,
    takenDown,
  };
}

export async function getAppeals(by: StaffMember, now: Date): Promise<AppealView[]> {
  const can = await powersOf(by);
  if (!can('appeals')) return [];
  const appeals = await reportStore().appeals();
  const nameOf = await memberNames(appeals.map((a) => a.memberId));
  const subjects = await loadSubjects(appeals, now);
  return appeals
    .map((a) => view(by, can, a, nameOf(a.memberId), subjects))
    .sort(
      (a, b) =>
        Number(!!a.appeal.decision) - Number(!!b.appeal.decision) ||
        b.appeal.at.localeCompare(a.appeal.at),
    );
}

export type AppealResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'notFound'
        | 'notAllowed'
        | 'decided'
        | 'sameStaff'
        | 'supervisor'
        | 'adminHold'
        | 'adminTakedown'
        | 'failed'
        | 'invalid';
    };

/**
 * Upholding ("lift") lifts the hold, reverses the ban, or puts the listing, event, plan or
 * review live.
 * A warning only applies to a ban.
 */
export async function decideAppeal(
  by: StaffMember,
  appealId: string,
  decision: AppealDecision,
  now: Date,
): Promise<AppealResult> {
  if (!(await may(by, 'appeals'))) return { ok: false, reason: 'notAllowed' };
  const appeal = (await reportStore().appeals()).find((a) => a.id === appealId);
  if (!appeal) return { ok: false, reason: 'notFound' };
  if (appeal.decision) return { ok: false, reason: 'decided' };
  if (decision === 'warning' && appeal.about !== 'banned') return { ok: false, reason: 'invalid' };
  const subjects = await loadSubjects([appeal], now);
  const v = view(by, await powersOf(by), appeal, await memberName(appeal.memberId), subjects);
  if (v.blocked) return { ok: false, reason: v.blocked };
  if (decision !== 'keep') {
    if (appeal.about === 'review') {
      if (!(await putBackReview(appeal.subjectId ?? ''))) return { ok: false, reason: 'failed' };
    } else if (appeal.about === 'listing' || appeal.about === 'event' || appeal.about === 'plan') {
      if (appeal.about === 'listing') {
        const record = await listingStore().get(appeal.subjectId ?? '');
        const listing = record?.removed ? undefined : record?.host;
        if (!listing || listing.state !== 'rejected') return { ok: false, reason: 'failed' };
        await removeDroppedPhotos(await listingStore().publish(listing.id, now));
        await listingStore().update(listing.id, { rejectionReason: null });
      } else if (appeal.about === 'plan') {
        const plan = await planStore().get(appeal.subjectId ?? '');
        if (!plan || plan.state !== 'rejected') return { ok: false, reason: 'failed' };
        plan.state = 'live';
        delete plan.rejectionReason;
        await planStore().save(plan);
        await adminStore().endTakedown('plan', plan.id);
      } else {
        const event = await eventStore().get(appeal.subjectId ?? '');
        if (!event || event.state !== 'rejected') return { ok: false, reason: 'failed' };
        event.state = 'live';
        delete event.rejectionReason;
        await eventStore().save(event);
        await adminStore().endTakedown('event', event.id);
      }
    } else {
      const done =
        appeal.about === 'banned'
          ? await reverseBan(by, appeal.memberId, decision === 'warning', now)
          : await endHold(by, appeal.memberId, 'Appeal upheld', now);
      if (!done.ok) return { ok: false, reason: 'failed' };
    }
  }
  appeal.decision = decision;
  appeal.decidedBy = by.id;
  appeal.decidedAt = now.toISOString();
  await reportStore().saveAppeal(appeal);
  const { about, subjectId } = appeal;
  const aboutHers = about !== 'banned' && about !== 'onHold';
  // A hold or ban that ended already told her that her account is open again.
  if (decision === 'keep' || aboutHers) {
    await notify(
      appeal.memberId,
      {
        kind: decision === 'keep' ? 'appealKept' : 'appealUpheld',
        by: by.id,
        // Of a review she wrote, she reads who it is about.
        title:
          about === 'review' ? subjects.reviews.get(subjectId ?? '')?.aboutName : v.subject?.title,
        ...(aboutHers && subjectId && { subject: { kind: about, id: subjectId } }),
      },
      now,
    );
  }
  await audit(
    by.id,
    'decidedAppeal',
    v.subject?.title ?? v.name,
    decision,
    now,
    aboutHers && subjectId
      ? { kind: about, id: subjectId }
      : { kind: 'member', id: appeal.memberId },
  );
  return { ok: true };
}
