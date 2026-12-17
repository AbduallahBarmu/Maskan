import 'server-only';
import { releaseHeldRequests } from '../reports';
import {
  byPriority,
  priorityOf,
  timeLeft,
  URGENT_HOURS,
  type Priority,
  type TimeLeft,
} from '@/lib/admin-rules';
import type { CaseEvent, CaseEventKind, StaffMember } from '@/types/admin';
import type { Member } from '@/types/member';
import type { Report, ReportCategory, ReportStatus } from '@/types/report';
import { adminStore } from '../../store/admin';
import { memberStore } from '../../store/members';
import type { MaskanEvent } from '@/types/event';
import type { Listing } from '@/types/listing';
import type { TravelPlan } from '@/types/plan';
import { eventStore } from '../../store/events';
import { messageStore } from '../../store/messages';
import { planStore } from '../../store/plans';
import { reportStore } from '../../store/reports';
import { reviewStore } from '../../store/reviews';
import { safetyStore } from '../../store/safety';
import { stayStore } from '../../store/stays';
import { getAllListings } from '../listings';
import { audit, getStaffNames, memberName, memberNames } from './core';

/** Reports as the safety desk sees them: urgent first, then oldest (Stage 1.8). */

export type ReportFilter = 'open' | 'urgent' | 'mine' | 'investigating' | 'resolved' | 'dismissed';

export interface ReportRow {
  report: Report;
  priority: Priority;
  createdAt: string;
  /** The reported thing, in a few words: "Selin", "Plan: Konya → Ankara". */
  about: { kind: Report['target']['kind']; label: string; detail?: string };
  /** Urgent only: time left of the 4 hours. */
  left: TimeLeft | null;
  assignedTo?: string;
}

/** What reports are about, read once per request. */
interface Subjects {
  listings: Listing[];
  plans: TravelPlan[];
  events: MaskanEvent[];
}

async function loadSubjects(): Promise<Subjects> {
  const [listings, plans, events] = await Promise.all([
    getAllListings(),
    planStore().all(),
    eventStore().all(),
  ]);
  return { listings, plans, events };
}

function aboutOf(
  report: Report,
  nameOf: (id: string | undefined) => string,
  { listings, plans, events }: Subjects,
): ReportRow['about'] {
  const t = report.target;
  switch (t.kind) {
    case 'member':
      return { kind: t.kind, label: nameOf(t.memberId) };
    case 'listing':
      return {
        kind: t.kind,
        label: listings.find((l) => l.id === t.listingId)?.title ?? '',
        detail: nameOf(report.subjectId),
      };
    case 'plan':
      return { kind: t.kind, label: plans.find((p) => p.id === t.planId)?.route.join(' → ') ?? '' };
    case 'event':
      return { kind: t.kind, label: events.find((e) => e.id === t.eventId)?.title ?? '' };
    case 'message':
      return { kind: t.kind, label: nameOf(report.subjectId) };
    case 'review':
      return { kind: t.kind, label: nameOf(report.subjectId) };
    case 'general':
      return { kind: t.kind, label: '' };
  }
}

function row(
  report: Report,
  now: Date,
  nameOf: (id: string | undefined) => string,
  subjects: Subjects,
  assignments: Map<string, string>,
): ReportRow {
  const live = report.status === 'open' || report.status === 'investigating';
  return {
    report,
    priority: priorityOf(report.category, report.urgent),
    createdAt: report.createdAt,
    about: aboutOf(report, nameOf, subjects),
    left: report.urgent && live ? timeLeft(report.createdAt, URGENT_HOURS, now) : null,
    assignedTo: assignments.get(report.id),
  };
}

/** The members a report row names. */
function namedIn(report: Report): (string | undefined)[] {
  return [report.target.kind === 'member' ? report.target.memberId : undefined, report.subjectId];
}

export async function getReportRows(
  filter: ReportFilter,
  staffId: string,
  now: Date,
): Promise<ReportRow[]> {
  const live = (r: Report) => r.status === 'open' || r.status === 'investigating';
  const assignments = await adminStore().assignments();
  const keep: Record<ReportFilter, (r: Report) => boolean> = {
    open: live,
    urgent: (r) => live(r) && r.urgent,
    mine: (r) => live(r) && assignments.get(r.id) === staffId,
    investigating: (r) => r.status === 'investigating',
    resolved: (r) => r.status === 'resolved',
    dismissed: (r) => r.status === 'dismissed',
  };
  const kept = (await reportStore().all()).filter(keep[filter]);
  const nameOf = await memberNames(kept.flatMap(namedIn));
  const subjects = await loadSubjects();
  const rows = kept.map((r) => row(r, now, nameOf, subjects, assignments));
  const closed = filter === 'resolved' || filter === 'dismissed';
  return closed
    ? rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : rows.sort(byPriority);
}

export async function getReportCounts(staffId: string) {
  const reports = await reportStore().all();
  const assignments = await adminStore().assignments();
  const live = reports.filter((r) => r.status === 'open' || r.status === 'investigating');
  return {
    open: live.length,
    urgent: live.filter((r) => r.urgent).length,
    mine: live.filter((r) => assignments.get(r.id) === staffId).length,
    investigating: reports.filter((r) => r.status === 'investigating').length,
  };
}

/** The reported account, as the desk needs it to decide. */
export interface SubjectView {
  member: Member;
  otherReports: number;
  messagesSent: number;
  womenMessaged: number;
  idCheck: 'passed' | 'notPassed' | 'waiting';
  stays: number;
  onHold: boolean;
}

async function subjectView(memberId: string, reportId: string): Promise<SubjectView | null> {
  const member = await memberStore().get(memberId);
  if (!member) return null;
  const threads = await messageStore().all();
  const sent = threads.flatMap((t) => t.messages.filter((m) => m.senderId === memberId));
  const women = new Set(
    threads
      .filter((t) => t.messages.some((m) => m.senderId === memberId))
      .flatMap((t) => t.memberIds.filter((id) => id !== memberId)),
  );
  const check = (await adminStore().idChecks()).find((c) => c.memberId === memberId);
  return {
    member,
    otherReports: (await reportStore().all()).filter(
      (r) => r.subjectId === memberId && r.id !== reportId,
    ).length,
    messagesSent: sent.length,
    womenMessaged: women.size,
    idCheck:
      member.verification === 'verified'
        ? 'passed'
        : check?.status === 'waiting'
          ? 'waiting'
          : 'notPassed',
    stays: (await stayStore().forGuest(memberId)).length,
    onHold: member.standing === 'onHold',
  };
}

export interface CaseView extends ReportRow {
  reporterName: string;
  subject: SubjectView | null;
  history: CaseEvent[];
  incident: boolean;
  /** Where it happened: the thread of a reported message. */
  threadId?: string;
  /** The reporter shares a trip: the desk can alert her contacts if she may be in danger. */
  reporterContacts: number;
  reporterSharing: boolean;
  /** The reported words: the message or review itself. */
  quote?: string;
  assignee?: string;
}

export async function getCase(id: string, now: Date): Promise<CaseView | null> {
  const report = await reportStore().get(id);
  if (!report) return null;
  const sharing = (await safetyStore().shares(report.reporterId)).some((s) => !s.stoppedAt);
  const nameOf = await memberNames([...namedIn(report), report.reporterId]);
  const admin = adminStore();
  const assignments = await admin.assignments();
  return {
    ...row(report, now, nameOf, await loadSubjects(), assignments),
    reporterName: nameOf(report.reporterId),
    subject: report.subjectId ? await subjectView(report.subjectId, report.id) : null,
    history: (await admin.caseHistory()).get(report.id) ?? [
      { at: report.createdAt, kind: 'received' },
    ],
    incident: (await admin.incidents()).has(report.id),
    threadId: report.target.kind === 'message' ? report.target.threadId : undefined,
    reporterContacts: (await safetyStore().contacts(report.reporterId)).length,
    reporterSharing: sharing,
    quote: await quoteOf(report),
    assignee: assignments.get(report.id),
  };
}

async function quoteOf(report: Report): Promise<string | undefined> {
  const t = report.target;
  if (t.kind === 'message') {
    return (await messageStore().get(t.threadId))?.messages.find((m) => m.id === t.messageId)?.body;
  }
  if (t.kind === 'review') return (await reviewStore().get(t.reviewId))?.text;
  return undefined;
}

export function findReport(id: string): Promise<Report | undefined> {
  return reportStore().get(id);
}

export async function logCase(
  reportId: string,
  kind: CaseEventKind,
  by: string | undefined,
  now: Date,
  detail?: string,
) {
  const events: CaseEvent[] = [];
  if (!(await adminStore().caseHistory()).has(reportId)) {
    const received = (await findReport(reportId))?.createdAt ?? now.toISOString();
    events.push({ at: received, kind: 'received' });
  }
  events.push({ at: now.toISOString(), kind, by, detail });
  await adminStore().addCaseEvents(reportId, events);
}

export type CaseResult = { ok: true } | { ok: false; reason: 'notFound' | 'closed' | 'empty' };

/** Opening the reported chat is logged: the reporter can ask who read it. */
export async function openCaseChat(by: StaffMember, id: string, now: Date): Promise<string | null> {
  const report = await findReport(id);
  if (!report || report.target.kind !== 'message') return null;
  // The read itself is in the audit log (content.readChat); this puts it on the case.
  await logCase(id, 'openedChat', by.id, now);
  return report.target.threadId;
}

export async function setStatus(
  by: StaffMember,
  id: string,
  status: Extract<ReportStatus, 'open' | 'investigating'>,
  now: Date,
): Promise<CaseResult> {
  const report = await findReport(id);
  if (!report) return { ok: false, reason: 'notFound' };
  if (report.status === 'resolved' || report.status === 'dismissed')
    return { ok: false, reason: 'closed' };
  if (report.status === status) return { ok: true };
  report.status = status;
  await reportStore().save(report);
  await logCase(id, 'status', by.id, now, status);
  await audit(by.id, 'status', report.reference, status, now);
  return { ok: true };
}

export async function assign(
  by: StaffMember,
  id: string,
  staffId: string,
  now: Date,
): Promise<CaseResult> {
  const report = await findReport(id);
  if (!report) return { ok: false, reason: 'notFound' };
  if ((await adminStore().assignments()).get(id) === staffId) return { ok: true };
  await adminStore().assign(id, staffId);
  await logCase(id, 'assigned', by.id, now, staffId);
  await audit(by.id, 'assigned', report.reference, (await getStaffNames())(staffId), now);
  return { ok: true };
}

export async function markIncident(by: StaffMember, id: string, now: Date): Promise<CaseResult> {
  const report = await findReport(id);
  if (!report) return { ok: false, reason: 'notFound' };
  if ((await adminStore().incidents()).has(id)) return { ok: true };
  await adminStore().markIncident(id);
  await logCase(id, 'incident', by.id, now);
  await audit(by.id, 'incident', report.reference, undefined, now);
  return { ok: true };
}

/**
 * Closes the case. "actionTaken" tells the reporter we acted; "noRuleBroken" that we
 * found nothing. Neither says who reported, or what happened to the other account.
 */
export async function closeCase(
  by: StaffMember,
  id: string,
  outcome: 'actionTaken' | 'noRuleBroken',
  now: Date,
): Promise<CaseResult> {
  const report = await findReport(id);
  if (!report) return { ok: false, reason: 'notFound' };
  if (report.status === 'resolved' || report.status === 'dismissed')
    return { ok: false, reason: 'closed' };
  report.status = outcome === 'actionTaken' ? 'resolved' : 'dismissed';
  report.outcome = outcome;
  await reportStore().save(report);
  await releaseHeldRequests(report.id, now);
  await logCase(id, outcome === 'actionTaken' ? 'resolved' : 'dismissed', by.id, now);
  await logCase(id, 'toldReporter', undefined, now, outcome);
  await audit(
    by.id,
    outcome === 'actionTaken' ? 'resolved' : 'dismissed',
    report.reference,
    undefined,
    now,
  );
  return { ok: true };
}

/** A message to the reporter or the reported account. Neither says who reported. */
export async function messageFromCase(
  by: StaffMember,
  id: string,
  to: 'reporter' | 'reported',
  text: string,
  now: Date,
): Promise<CaseResult> {
  const report = await findReport(id);
  if (!report) return { ok: false, reason: 'notFound' };
  if (!text.trim()) return { ok: false, reason: 'empty' };
  await logCase(id, 'messaged', by.id, now, to);
  await audit(
    by.id,
    'messaged',
    await memberName(to === 'reporter' ? report.reporterId : report.subjectId),
    report.reference,
    now,
  );
  return { ok: true };
}

/** A moderator cannot ban: she holds the account and sends the case to a supervisor. */
export async function sendToSupervisor(
  by: StaffMember,
  id: string,
  now: Date,
): Promise<CaseResult> {
  const report = await findReport(id);
  if (!report) return { ok: false, reason: 'notFound' };
  await logCase(id, 'toSupervisor', by.id, now);
  await audit(by.id, 'toSupervisor', report.reference, undefined, now);
  return { ok: true };
}

/**
 * Alerts the reporter's trusted contacts: she may be in danger and is not answering.
 * They get her first name, her last city and how to reach the safety team; never the
 * address. TODO(Phase 6): sent by text and email.
 */
export async function alertContacts(
  by: StaffMember,
  id: string,
  tellHer: boolean,
  now: Date,
): Promise<CaseResult & { count?: number }> {
  const report = await findReport(id);
  if (!report) return { ok: false, reason: 'notFound' };
  const count = (await safetyStore().contacts(report.reporterId)).length;
  if (count === 0) return { ok: false, reason: 'empty' };
  await logCase(id, 'alert', by.id, now, tellHer ? 'told' : undefined);
  await audit(by.id, 'alertContacts', await memberName(report.reporterId), report.reference, now);
  return { ok: true, count };
}

/** Called after a hold or ban from a case, so its chain shows it. */
export async function noteAccountAction(
  id: string,
  kind: 'hold' | 'ban' | 'warned' | 'removedMessage',
  by: string,
  now: Date,
) {
  await logCase(id, kind, by, now);
}

/** Reports this week, by category, for the overview. */
export async function reportsThisWeek(now: Date): Promise<Record<ReportCategory, number>> {
  const since = now.getTime() - 7 * 86_400_000;
  const counts = {
    safety: 0,
    suspectedMan: 0,
    harassment: 0,
    fraud: 0,
    rules: 0,
    spam: 0,
    other: 0,
  };
  for (const r of await reportStore().all()) {
    if (Date.parse(r.createdAt) >= since) counts[r.category] += 1;
  }
  return counts;
}

/** Minutes from an urgent report to the first thing a person did, on average. */
export async function averageFirstAnswer(): Promise<number | null> {
  const history = await adminStore().caseHistory();
  const minutes = (await reportStore().all())
    .filter((r) => r.urgent)
    .map((r) => {
      const first = (history.get(r.id) ?? []).find((e) => e.by);
      return first ? (Date.parse(first.at) - Date.parse(r.createdAt)) / 60_000 : null;
    })
    .filter((m): m is number => m !== null);
  if (minutes.length === 0) return null;
  return Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length);
}

/** Who holds an account and why, for the case and user pages. */
export function holdFor(memberId: string) {
  return adminStore().decision('hold', memberId);
}
