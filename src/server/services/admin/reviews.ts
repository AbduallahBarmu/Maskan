import 'server-only';
import type { StaffMember, Takedown } from '@/types/admin';
import type { Report } from '@/types/report';
import { reportStore } from '../../store/reports';
import { reviewStore } from '../../store/reviews';
import { notify } from '../notices';
import { getDecisionAppeal } from '../reports';
import { getReviewViews, type ReviewView } from '../reviews';
import { audit, madeByAdmin, namesReporter, may } from './core';
import { isLive, workedByOther } from './ownership';
import type { RestoreBlock } from './posts';
import { endCase } from './reports';

/**
 * Reviews staff may act on: published, reported or removed ones. One that still waits for
 * the other side is nobody's business. Staff remove or restore; they never change words.
 */

export type StaffReviewStatus = 'published' | 'waiting' | 'removed';

export interface StaffReview extends ReviewView {
  status: StaffReviewStatus;
  /** Open reports about it. */
  reports: Report[];
  removal?: Takedown;
  /** An admin removed it and this staff member is not one, or its writer appealed. */
  restoreBlocked?: RestoreBlock;
}

const aboutReview = (r: Report, id: string) =>
  r.target.kind === 'review' && r.target.reviewId === id;

async function staffViews(
  by: StaffMember,
  keep: { id?: string; authorId?: string },
  now: Date,
): Promise<StaffReview[]> {
  const [views, reports, stored] = await Promise.all([
    getReviewViews(
      (r) => !r.deleted && (keep.id ? r.id === keep.id : r.authorId === keep.authorId),
      now,
    ),
    reportStore().all(),
    reviewStore().all(),
  ]);
  const found: StaffReview[] = [];
  for (const view of views) {
    const { id, removed } = view.review;
    if (!removed && !view.published && !reports.some((r) => aboutReview(r, id))) continue;
    const removal = stored.find((r) => r.id === id)?.removal;
    const locked =
      removed &&
      removal &&
      !(await may(by, 'undoAdminTakedown')) &&
      (await madeByAdmin(removal.by));
    const appealed = removed && (await getDecisionAppeal(view.review.authorId, 'review', id));
    found.push({
      ...view,
      status: removed ? 'removed' : view.published ? 'published' : 'waiting',
      reports: reports.filter((r) => isLive(r) && aboutReview(r, id)),
      removal,
      restoreBlocked: locked ? 'adminTakedown' : appealed ? 'appealed' : undefined,
    });
  }
  return found;
}

export async function getStaffReview(
  by: StaffMember,
  id: string,
  now: Date,
): Promise<StaffReview | null> {
  return (await staffViews(by, { id }, now))[0] ?? null;
}

/** What a member wrote about others, newest first, for her record. */
export function getReviewsBy(by: StaffMember, authorId: string, now: Date): Promise<StaffReview[]> {
  return staffViews(by, { authorId }, now);
}

export type StaffReviewResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'notFound'
        | 'notAllowed'
        | 'invalid'
        | 'namesReporter'
        | 'owned'
        | 'noReports'
        | RestoreBlock;
    };

async function closeReports(
  by: StaffMember,
  view: StaffReview,
  outcome: 'actionTaken' | 'noRuleBroken',
  now: Date,
) {
  for (const r of view.reports) await endCase(by, r.id, outcome, now);
}

export const reviewLabel = (view: ReviewView) =>
  `Review by ${view.authorName} about ${view.aboutName}`;

/** Hides a review from everyone, with a reason its writer reads, and answers its reports. */
export async function removeReview(
  by: StaffMember,
  id: string,
  reason: string,
  now: Date,
): Promise<StaffReviewResult> {
  if (!(await may(by, 'reviews'))) return { ok: false, reason: 'notAllowed' };
  const view = await getStaffReview(by, id, now);
  if (!view || view.status === 'removed') return { ok: false, reason: 'notFound' };
  if (
    await workedByOther(
      by,
      view.reports.map((r) => r.id),
    )
  ) {
    return { ok: false, reason: 'owned' };
  }
  const why = reason.trim().slice(0, 500);
  if (!why) return { ok: false, reason: 'invalid' };
  const { authorId } = view.review;
  if (await namesReporter(authorId, why)) return { ok: false, reason: 'namesReporter' };
  const review = await reviewStore().get(id);
  if (!review) return { ok: false, reason: 'notFound' };
  await reviewStore().save({
    ...review,
    removed: true,
    removal: { by: by.id, at: now.toISOString(), reason: why },
  });
  await notify(
    authorId,
    {
      kind: 'reviewRemoved',
      by: by.id,
      text: why,
      title: view.aboutName,
      subject: { kind: 'review', id },
    },
    now,
  );
  await audit(by.id, 'reviewRemoved', reviewLabel(view), why, now, { kind: 'review', id });
  await closeReports(by, view, 'actionTaken', now);
  return { ok: true };
}

/** Puts a removed review back as it was: in ./appeals.ts too, when its writer wins. */
export async function putBackReview(id: string): Promise<boolean> {
  const review = await reviewStore().get(id);
  if (!review?.removed || review.deleted) return false;
  await reviewStore().save({ ...review, removed: undefined, removal: undefined });
  return true;
}

/** Restores a removed review. The reason is for the audit log. */
export async function restoreReview(
  by: StaffMember,
  id: string,
  reason: string,
  now: Date,
): Promise<StaffReviewResult> {
  if (!(await may(by, 'reviews'))) return { ok: false, reason: 'notAllowed' };
  const view = await getStaffReview(by, id, now);
  if (!view || view.status !== 'removed') return { ok: false, reason: 'notFound' };
  if (view.restoreBlocked) return { ok: false, reason: view.restoreBlocked };
  if (!reason.trim()) return { ok: false, reason: 'invalid' };
  if (!(await putBackReview(id))) return { ok: false, reason: 'notFound' };
  await notify(
    view.review.authorId,
    { kind: 'reviewRestored', by: by.id, title: view.aboutName },
    now,
  );
  await audit(by.id, 'reviewRestored', reviewLabel(view), reason, now, { kind: 'review', id });
  return { ok: true };
}

/** The reports about it are closed: no rule was broken, and it stays. */
export async function keepReview(
  by: StaffMember,
  id: string,
  now: Date,
): Promise<StaffReviewResult> {
  if (!(await may(by, 'reviews'))) return { ok: false, reason: 'notAllowed' };
  const view = await getStaffReview(by, id, now);
  if (!view || view.status === 'removed') return { ok: false, reason: 'notFound' };
  if (view.reports.length === 0) return { ok: false, reason: 'noReports' };
  if (
    await workedByOther(
      by,
      view.reports.map((r) => r.id),
    )
  ) {
    return { ok: false, reason: 'owned' };
  }
  await audit(by.id, 'reviewKept', reviewLabel(view), 'No rule broken', now, {
    kind: 'review',
    id,
  });
  await closeReports(by, view, 'noRuleBroken', now);
  return { ok: true };
}
