import 'server-only';
import { staffCan } from '@/lib/admin-rules';
import type { StaffMember, Takedown } from '@/types/admin';
import type { Report } from '@/types/report';
import { reportStore } from '../../store/reports';
import { reviewStore } from '../../store/reviews';
import { notify } from '../notices';
import { getReviewViews, type ReviewView } from '../reviews';
import { audit, madeByAdmin, namesReporter } from './core';
import { isLive, workedByOther } from './ownership';
import { closeCase } from './reports';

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
  /** An admin removed it, and this staff member is not one. */
  restoreBlocked?: 'adminTakedown';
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
      !staffCan(by.role, 'undoAdminTakedown') &&
      (await madeByAdmin(removal.by));
    found.push({
      ...view,
      status: removed ? 'removed' : view.published ? 'published' : 'waiting',
      reports: reports.filter((r) => isLive(r) && aboutReview(r, id)),
      removal,
      restoreBlocked: locked ? 'adminTakedown' : undefined,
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
      reason: 'notFound' | 'invalid' | 'namesReporter' | 'owned' | 'noReports' | 'adminTakedown';
    };

async function closeReports(
  by: StaffMember,
  view: StaffReview,
  outcome: 'actionTaken' | 'noRuleBroken',
  now: Date,
) {
  for (const r of view.reports) await closeCase(by, r.id, outcome, now);
}

const label = (view: StaffReview) => `Review by ${view.authorName} about ${view.aboutName}`;

/** Hides a review from everyone, with a reason its writer reads, and answers its reports. */
export async function removeReview(
  by: StaffMember,
  id: string,
  reason: string,
  now: Date,
): Promise<StaffReviewResult> {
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
    { kind: 'reviewRemoved', by: by.id, text: why, title: view.aboutName },
    now,
  );
  await audit(by.id, 'reviewRemoved', label(view), why, now);
  await closeReports(by, view, 'actionTaken', now);
  return { ok: true };
}

/** Puts a removed review back as it was. The reason is for the audit log. */
export async function restoreReview(
  by: StaffMember,
  id: string,
  reason: string,
  now: Date,
): Promise<StaffReviewResult> {
  const view = await getStaffReview(by, id, now);
  if (!view || view.status !== 'removed') return { ok: false, reason: 'notFound' };
  if (view.restoreBlocked) return { ok: false, reason: view.restoreBlocked };
  if (!reason.trim()) return { ok: false, reason: 'invalid' };
  const review = await reviewStore().get(id);
  if (!review) return { ok: false, reason: 'notFound' };
  await reviewStore().save({ ...review, removed: undefined, removal: undefined });
  await notify(review.authorId, { kind: 'reviewRestored', by: by.id, title: view.aboutName }, now);
  await audit(by.id, 'reviewRestored', label(view), reason, now);
  return { ok: true };
}

/** The reports about it are closed: no rule was broken, and it stays. */
export async function keepReview(
  by: StaffMember,
  id: string,
  now: Date,
): Promise<StaffReviewResult> {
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
  await audit(by.id, 'reviewKept', label(view), 'No rule broken', now);
  await closeReports(by, view, 'noRuleBroken', now);
  return { ok: true };
}
