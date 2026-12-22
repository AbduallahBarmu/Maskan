import 'server-only';
import type { CaseEvent } from '@/types/admin';
import {
  isUrgent,
  REPORT_DETAILS_MAX_LENGTH,
  REPORT_MAX_PICTURES,
  reportReference,
} from '@/lib/message-rules';
import { currentStatus, isWaiting } from '@/lib/stay-rules';
import type { Member } from '@/types/member';
import type {
  Appeal,
  AppealSubject,
  Report,
  ReportCategory,
  ReportTarget,
  Standing,
} from '@/types/report';
import { eventStore } from '../store/events';
import { listingStore } from '../store/listings';
import { messageStore } from '../store/messages';
import { reportStore } from '../store/reports';
import { reviewStore } from '../store/reviews';
import { planStore } from '../store/plans';
import { memberStore } from '../store/members';
import { stayStore } from '../store/stays';
import { adminStore } from '../store/admin';
import { notify } from './notices';
import { fileStorage, type UploadTarget } from '../storage';
import {
  keepCleanPicture,
  MAX_PICTURE_BYTES,
  pictureProblem,
  UUID,
  type FileProblem,
  type PhotoInfo,
} from './pictures';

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
async function resolve(
  target: ReportTarget,
  reporterId: string,
): Promise<{ subjectId?: string; label: string } | null> {
  switch (target.kind) {
    case 'general':
      return { label: '' };
    case 'member': {
      const m = await memberStore().get(target.memberId);
      return m && !m.deletedAt ? { subjectId: m.id, label: m.firstName } : null;
    }
    case 'listing': {
      const l = (await listingStore().get(target.listingId))?.listing;
      return l ? { subjectId: l.host.memberId, label: l.title } : null;
    }
    case 'plan': {
      const p = await planStore().get(target.planId);
      return p ? { subjectId: p.posterId, label: p.route.join(' → ') } : null;
    }
    case 'event': {
      const e = await eventStore().get(target.eventId);
      return e ? { subjectId: e.organizerId, label: e.title } : null;
    }
    case 'message': {
      const found = await messageStore().get(target.threadId);
      const thread = found?.memberIds.includes(reporterId) ? found : undefined;
      const msg = thread?.messages.find((m) => m.id === target.messageId);
      return msg ? { subjectId: msg.senderId, label: msg.body.slice(0, 80) } : null;
    }
    case 'review': {
      const found = await reviewStore().get(target.reviewId);
      const r = found && !found.deleted && !found.removed ? found : undefined;
      return r ? { subjectId: r.authorId, label: r.text.slice(0, 80) } : null;
    }
  }
}

export async function describeTarget(
  target: ReportTarget,
  reporterId: string,
): Promise<TargetSummary | null> {
  const found = await resolve(target, reporterId);
  return found ? { kind: target.kind, label: found.label } : null;
}

export type FileReportResult =
  | { ok: true; reference: string; urgent: boolean }
  | {
      ok: false;
      reason: 'notFound' | 'self' | 'category' | 'tooLong' | 'tooManyPictures' | 'notImage';
    };

/** Where her browser sends a screenshot before the report is sent, and where it is kept. */
const incomingScreenshot = (memberId: string, id: string) =>
  `report-pictures/${memberId}/incoming-${id}`;
export const screenshotKey = (memberId: string, id: string) =>
  `report-pictures/${memberId}/${id}.jpg`;

export type ScreenshotUpload =
  { ok: true; id: string; target: UploadTarget } | { ok: false; reason: FileProblem };

/** Step 1 for each screenshot: an address her browser sends it to. */
export async function startScreenshot(
  reporter: Member,
  file: PhotoInfo,
): Promise<ScreenshotUpload> {
  const problem = pictureProblem(file);
  if (problem) return { ok: false, reason: problem };
  const id = crypto.randomUUID();
  const target = await fileStorage().uploadTarget(
    incomingScreenshot(reporter.id, id),
    file.type,
    file.size,
  );
  return { ok: true, id, target };
}

/** A report's screenshot for staff: the cleaned JPEG, or null. */
export async function readScreenshot(reportId: string, n: number): Promise<Buffer | null> {
  const report = (await reportStore().all()).find((r) => r.id === reportId);
  const key = report?.pictures?.[n];
  if (!key?.startsWith('report-pictures/')) return null;
  return fileStorage().read(key, MAX_PICTURE_BYTES);
}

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
  pictures: string[] = [],
): Promise<FileReportResult> {
  if (!REPORT_CATEGORIES.includes(category)) return { ok: false, reason: 'category' };
  if (details.length > REPORT_DETAILS_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  if (pictures.length > REPORT_MAX_PICTURES) return { ok: false, reason: 'tooManyPictures' };
  if (pictures.some((p) => !UUID.test(p))) return { ok: false, reason: 'notImage' };
  const found = await resolve(target, reporter.id);
  if (!found) return { ok: false, reason: 'notFound' };
  if (found.subjectId === reporter.id) return { ok: false, reason: 'self' };
  // Each screenshot she sent is cleaned of its metadata and kept for the moderators.
  const kept = await Promise.all(
    pictures.map((id) =>
      keepCleanPicture(incomingScreenshot(reporter.id, id), screenshotKey(reporter.id, id)),
    ),
  );
  if (kept.some((ok) => !ok)) {
    await fileStorage().remove(pictures.map((id) => screenshotKey(reporter.id, id)));
    return { ok: false, reason: 'notImage' };
  }
  const urgent = isUrgent(category);
  const n = await reportStore().nextNumber();
  const id = `report-${n}`;
  const reference = reportReference(n);
  await reportStore().insert({
    id,
    reference,
    reporterId: reporter.id,
    target,
    subjectId: found.subjectId,
    category,
    details: details.trim(),
    ...(pictures.length > 0 && { pictures: pictures.map((id) => screenshotKey(reporter.id, id)) }),
    urgent,
    status: 'open',
    createdAt: now.toISOString(),
  });
  const at = now.toISOString();
  const history: CaseEvent[] = [
    { at, kind: 'received' },
    ...(urgent ? [{ at, kind: 'markedUrgent' as const }] : []),
  ];
  if (urgent && found.subjectId) {
    const subject = await memberStore().get(found.subjectId);
    if (subject && standingOf(subject) === 'active') {
      const message = 'Your account is on hold while we review a report.';
      await adminStore().changeStanding(subject.id, 'onHold', {
        set: {
          kind: 'hold',
          decision: {
            by: 'system',
            at,
            reason: category === 'suspectedMan' ? 'suspectedMan' : 'report',
            message,
            caseRef: reference,
          },
        },
      });
      await notify(subject.id, { kind: 'hold', by: 'system', text: message }, now);
      history.push({ at, kind: 'paused' });
    }
  }
  await adminStore().addCaseEvents(id, history);
  if (target.kind === 'member' && found.subjectId) {
    await holdRequestsFrom(found.subjectId, reporter.id, id, now);
  }
  return { ok: true, reference, urgent };
}

/**
 * A host reports a woman whose request waits on her: the request is held, its clock
 * stopped, until a moderator closes the report.
 */
async function holdRequestsFrom(guestId: string, hostId: string, reportId: string, now: Date) {
  const hostRooms = new Set(
    (await listingStore().forHost(hostId)).flatMap((r) => (r.listing ? [r.listing.id] : [])),
  );
  for (const stay of await stayStore().forGuest(guestId)) {
    if (
      !hostRooms.has(stay.listingId) ||
      stay.heldForReport ||
      !isWaiting(currentStatus(stay, now))
    ) {
      continue;
    }
    const leftMs = stay.expiresAt ? Date.parse(stay.expiresAt) - now.getTime() : 0;
    await stayStore().update(stay.id, {
      heldForReport: { reportId, leftMs },
      expiresAt: undefined,
    });
  }
}

/** A report closed: requests it held wait again, with the time they had left. */
export async function releaseHeldRequests(reportId: string, now: Date): Promise<void> {
  for (const stay of await stayStore().all()) {
    if (stay.heldForReport?.reportId !== reportId) continue;
    const left = Math.max(stay.heldForReport.leftMs, 60 * 60 * 1000);
    await stayStore().update(stay.id, {
      expiresAt: new Date(now.getTime() + left).toISOString(),
      heldForReport: undefined,
    });
  }
}

export interface ReportView {
  report: Report;
  target: TargetSummary | null;
}

/** Her reports, newest first. */
export async function getMyReports(memberId: string): Promise<ReportView[]> {
  const mine = (await reportStore().all())
    .filter((r) => r.reporterId === memberId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Promise.all(
    mine.map(async (report) => ({ report, target: await describeTarget(report.target, memberId) })),
  );
}

export async function getMyReport(memberId: string, id: string): Promise<ReportView | null> {
  const found = await reportStore().get(id);
  const report = found?.reporterId === memberId ? found : undefined;
  return report ? { report, target: await describeTarget(report.target, memberId) } : null;
}

export function standingOf(member: Member): Standing {
  return member.standing ?? 'active';
}

/** Whether she can book, host, message, post or join. */
export function canAct(member: Member): boolean {
  return standingOf(member) === 'active';
}

/** Her appeal against the hold or ban she is under now, if she sent one. */
export async function getAppeal(memberId: string): Promise<Appeal | null> {
  const member = await memberStore().get(memberId);
  if (!member) return null;
  const standing = standingOf(member);
  if (standing === 'active') return null;
  const hers = (await reportStore().appeals()).filter(
    (a) => a.memberId === memberId && a.about === standing,
  );
  const decision = await adminStore().decision(standing === 'onHold' ? 'hold' : 'ban', memberId);
  // An answered appeal belongs to the decision it was about: a later hold can be appealed.
  return (
    hers.find((a) => !a.decision) ??
    hers.find((a) => !decision || Date.parse(a.at) >= Date.parse(decision.at)) ??
    null
  );
}

/** What she is told about her hold: the words written for her, and when it ends by itself. */
export async function getHoldDetails(
  memberId: string,
): Promise<{ message?: string; until?: string } | null> {
  const hold = await adminStore().decision('hold', memberId);
  return hold ? { message: hold.message, until: hold.until } : null;
}

export const APPEAL_MAX_LENGTH = 2000;

export type AppealResult =
  { ok: true } | { ok: false; reason: 'notNeeded' | 'already' | 'empty' | 'tooLong' };

/** One appeal per decision. A different moderator answers; she reads it in her account. */
export async function appeal(member: Member, text: string, now: Date): Promise<AppealResult> {
  const standing = standingOf(member);
  if (standing === 'active') return { ok: false, reason: 'notNeeded' };
  if (await getAppeal(member.id)) return { ok: false, reason: 'already' };
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (trimmed.length > APPEAL_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  await reportStore().insertAppeal({
    id: crypto.randomUUID(),
    memberId: member.id,
    text: trimmed,
    at: now.toISOString(),
    about: standing,
  });
  return { ok: true };
}

/**
 * Her appeal against a rejected listing (host listing id), event or plan, or a removed
 * review, if she sent one.
 */
export async function getDecisionAppeal(
  memberId: string,
  about: AppealSubject,
  subjectId: string,
): Promise<Appeal | null> {
  const all = await reportStore().appeals();
  return (
    all.find(
      (a) =>
        a.memberId === memberId &&
        a.about === about &&
        a.subjectId === subjectId &&
        // One she won is over: refused after an edit, or removed again, is a new decision.
        a.decision !== 'lift',
    ) ?? null
  );
}

/**
 * One appeal against a rejected listing, event or plan, or a removed review, from the woman who
 * made it. A different moderator from the one who decided answers; upheld, it goes live.
 */
export async function appealDecision(
  member: Member,
  about: AppealSubject,
  subjectId: string,
  text: string,
  now: Date,
): Promise<AppealResult> {
  const rejected =
    about === 'listing'
      ? (await listingStore().forHost(member.id)).some(
          (r) => r.host.id === subjectId && r.host.state === 'rejected',
        )
      : about === 'event'
        ? await eventStore()
            .get(subjectId)
            .then((e) => e?.organizerId === member.id && e.state === 'rejected')
        : about === 'plan'
          ? await planStore()
              .get(subjectId)
              .then((p) => p?.posterId === member.id && p.state === 'rejected')
          : about === 'review' &&
            (await reviewStore()
              .get(subjectId)
              .then((r) => r?.authorId === member.id && !!r.removed && !r.deleted));
  if (!rejected) return { ok: false, reason: 'notNeeded' };
  if (await getDecisionAppeal(member.id, about, subjectId)) return { ok: false, reason: 'already' };
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (trimmed.length > APPEAL_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  await reportStore().insertAppeal({
    id: crypto.randomUUID(),
    memberId: member.id,
    text: trimmed,
    at: now.toISOString(),
    about,
    subjectId,
  });
  return { ok: true };
}
