import 'server-only';
import { isUrgent, REPORT_DETAILS_MAX_LENGTH, reportReference } from '@/lib/message-rules';
import type { Member } from '@/types/member';
import type { Appeal, Report, ReportCategory, ReportTarget, Standing } from '@/types/report';
import { events } from '../mock/events';
import { listings } from '../mock/listings';
import { members } from '../mock/members';
import { threads } from '../mock/messages';
import { plans } from '../mock/plans';
import { caseHistory, holds } from '../mock/admin';
import { appeals, reports } from '../mock/reports';
import { reviews } from '../mock/reviews';

/**
 * Reports and account standing. In Phase 7 moderators work these from the admin console;
 * until then a report stays open, and an urgent one holds the account it is about.
 */

export const REPORT_CATEGORIES: ReportCategory[] = [
  'safety',
  'suspectedMan',
  'harassment',
  'fraud',
  'rules',
  'spam',
  'other',
];

/** What she sees about the thing she reported, never more than she could see before. */
export interface TargetSummary {
  kind: ReportTarget['kind'];
  label: string;
}

/**
 * The member a report is about, and a short label for it; null when it does not exist
 * or is not something `reporterId` can see.
 */
function resolve(
  target: ReportTarget,
  reporterId: string,
): { subjectId?: string; label: string } | null {
  switch (target.kind) {
    case 'general':
      return { label: '' };
    case 'member': {
      const m = members.find((x) => x.id === target.memberId && !x.deletedAt);
      return m ? { subjectId: m.id, label: m.firstName } : null;
    }
    case 'listing': {
      const l = listings.find((x) => x.id === target.listingId);
      return l ? { subjectId: l.host.memberId, label: l.title } : null;
    }
    case 'plan': {
      const p = plans.find((x) => x.id === target.planId);
      return p ? { subjectId: p.posterId, label: p.route.join(' → ') } : null;
    }
    case 'event': {
      const e = events.find((x) => x.id === target.eventId);
      return e ? { subjectId: e.organizerId, label: e.title } : null;
    }
    case 'message': {
      const thread = threads.find(
        (t) => t.id === target.threadId && t.memberIds.includes(reporterId),
      );
      const msg = thread?.messages.find((m) => m.id === target.messageId);
      return msg ? { subjectId: msg.senderId, label: msg.body.slice(0, 80) } : null;
    }
    case 'review': {
      const r = reviews.find((x) => x.id === target.reviewId && !x.deleted && !x.removed);
      return r ? { subjectId: r.authorId, label: r.text.slice(0, 80) } : null;
    }
  }
}

export async function describeTarget(
  target: ReportTarget,
  reporterId: string,
): Promise<TargetSummary | null> {
  const found = resolve(target, reporterId);
  return found ? { kind: target.kind, label: found.label } : null;
}

export type FileReportResult =
  | { ok: true; reference: string; urgent: boolean }
  | { ok: false; reason: 'notFound' | 'self' | 'category' | 'tooLong' };

/**
 * Files a report. The woman it is about is never told who sent it. Safety and suspected
 * man reports are urgent (answered within 4 hours) and hold her account while we look.
 */
export async function fileReport(
  reporter: Member,
  target: ReportTarget,
  category: ReportCategory,
  details: string,
  now: Date,
): Promise<FileReportResult> {
  if (!REPORT_CATEGORIES.includes(category)) return { ok: false, reason: 'category' };
  if (details.length > REPORT_DETAILS_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  const found = resolve(target, reporter.id);
  if (!found) return { ok: false, reason: 'notFound' };
  if (found.subjectId === reporter.id) return { ok: false, reason: 'self' };
  const urgent = isUrgent(category);
  const reference = reportReference(reports.length + 1);
  reports.push({
    id: `report-${reports.length + 1}`,
    reference,
    reporterId: reporter.id,
    target,
    subjectId: found.subjectId,
    category,
    details: details.trim(),
    urgent,
    status: 'open',
    createdAt: now.toISOString(),
  });
  const at = now.toISOString();
  caseHistory[`report-${reports.length}`] = [
    { at, kind: 'received' },
    ...(urgent ? [{ at, kind: 'markedUrgent' as const }] : []),
  ];
  if (urgent && found.subjectId) {
    const subject = members.find((m) => m.id === found.subjectId);
    if (subject && standingOf(subject) === 'active') {
      subject.standing = 'onHold';
      holds[subject.id] = {
        by: 'system',
        at,
        reason: category === 'suspectedMan' ? 'suspectedMan' : 'report',
        message: 'Your account is on hold while we review a report.',
        caseRef: reference,
      };
      caseHistory[`report-${reports.length}`].push({ at, kind: 'paused' });
    }
  }
  return { ok: true, reference, urgent };
}

export interface ReportView {
  report: Report;
  target: TargetSummary | null;
}

/** Her reports, newest first. */
export async function getMyReports(memberId: string): Promise<ReportView[]> {
  const mine = reports
    .filter((r) => r.reporterId === memberId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Promise.all(
    mine.map(async (report) => ({ report, target: await describeTarget(report.target, memberId) })),
  );
}

export async function getMyReport(memberId: string, id: string): Promise<ReportView | null> {
  const report = reports.find((r) => r.id === id && r.reporterId === memberId);
  return report ? { report, target: await describeTarget(report.target, memberId) } : null;
}

export function standingOf(member: Member): Standing {
  return member.standing ?? 'active';
}

/** Whether she can book, host, message, post or join. */
export function canAct(member: Member): boolean {
  return standingOf(member) === 'active';
}

export async function getAppeal(memberId: string): Promise<Appeal | null> {
  const standing = standingOf(members.find((m) => m.id === memberId)!);
  return appeals.find((a) => a.memberId === memberId && a.about === standing) ?? null;
}

export const APPEAL_MAX_LENGTH = 2000;

export type AppealResult =
  { ok: true } | { ok: false; reason: 'notNeeded' | 'already' | 'empty' | 'tooLong' };

/** One appeal per decision. A different moderator answers, by email. */
export async function appeal(member: Member, text: string, now: Date): Promise<AppealResult> {
  const standing = standingOf(member);
  if (standing === 'active') return { ok: false, reason: 'notNeeded' };
  if (await getAppeal(member.id)) return { ok: false, reason: 'already' };
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (trimmed.length > APPEAL_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  appeals.push({ memberId: member.id, text: trimmed, at: now.toISOString(), about: standing });
  return { ok: true };
}
