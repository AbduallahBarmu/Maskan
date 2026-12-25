import 'server-only';
import {
  APPEAL_DAYS,
  DISPUTE_HOURS,
  FLAGGED_HOURS,
  REPORT_HOURS,
  timeLeft,
  URGENT_HOURS,
  type TimeLeft,
} from '@/lib/admin-rules';
import { shiftTimes } from '@/lib/shift-rules';
import type { StaffMember } from '@/types/admin';
import type { ReportCategory } from '@/types/report';
import { adminStore } from '../../store/admin';
import { stayStore } from '../../store/stays';
import { getAppeals } from './appeals';
import { memberNames, openFlaggedMessages, powersOf } from './core';
import { getListingQueue } from './listings';
import { getOnDuty, getOwners } from './ownership';
import { getPosts, postHref } from './posts';
import { getReportRows } from './reports';
import { getRequests } from './requests';
import { getIdChecks } from './verifications';

/**
 * "My work": everything that waits for this staff member, from every queue, in one list.
 * Urgent reports first, then the closest deadline. The deadlines are what Maskan promises
 * members; a trip or event has to be answered before it starts. What has no promise comes
 * last, oldest first.
 */

export type WorkKind =
  | 'report'
  | 'idCheck'
  | 'listing'
  | 'plan'
  | 'event'
  | 'appeal'
  | 'dispute'
  | 'request'
  | 'flagged';

export interface WorkItem {
  kind: WorkKind;
  id: string;
  /** Who or what it is about. */
  title: string;
  /** A report's number. */
  reference?: string;
  category?: ReportCategory;
  /** Flagged messages: how many. */
  count?: number;
  urgent: boolean;
  since: string;
  left: TimeLeft | null;
  href: string;
  /** Reports only: the staff member who has it. */
  owner?: string;
}

export const WORK_TABS = ['todo', 'late', 'mine', 'others'] as const;
export type WorkTab = (typeof WORK_TABS)[number];

/** Time until a deadline that was set at `since`. */
function until(due: string, since: string, now: Date): TimeLeft {
  const hours = (Date.parse(due) - Date.parse(since)) / 3_600_000;
  if (hours > 0) return timeLeft(since, hours, now);
  return { minutes: Math.floor((Date.parse(due) - now.getTime()) / 60_000), tone: 'late' };
}

export const WORK_GROUPS = ['urgent', 'late', 'next'] as const;
export type WorkGroup = (typeof WORK_GROUPS)[number];

/** The list's headings, in its own order: an urgent report comes before late ordinary work. */
export function groupOf(item: WorkItem): WorkGroup {
  if (item.urgent) return 'urgent';
  return item.left && item.left.minutes <= 0 ? 'late' : 'next';
}

export function byDeadline(a: WorkItem, b: WorkItem): number {
  return (
    Number(b.urgent) - Number(a.urgent) ||
    Number(!a.left) - Number(!b.left) ||
    (a.left && b.left ? a.left.minutes - b.left.minutes : 0) ||
    a.since.localeCompare(b.since)
  );
}

async function allWork(by: StaffMember, now: Date): Promise<WorkItem[]> {
  const can = await powersOf(by);
  const admin = can('answerRequests');
  const [reports, owners, checks, listings, posts, appeals, disputes, requests, flagged] =
    await Promise.all([
      can('reports') ? getReportRows('open', by.id, now) : [],
      getOwners(),
      can('idChecks') ? getIdChecks('waiting', now) : [],
      can('listings') ? getListingQueue('waiting', now) : [],
      can('posts') ? getPosts('waiting', now) : [],
      getAppeals(by, now),
      can('bookings') ? adminStore().disputes() : [],
      admin ? getRequests() : [],
      can('readChat') ? openFlaggedMessages() : [],
    ]);
  const waiting = requests.filter((q) => q.status === 'waiting');
  const nameOf = await memberNames(waiting.map((q) => q.memberId));
  const stays = await stayStore().all();

  const items: WorkItem[] = [
    ...reports.map(({ report, about }) => ({
      kind: 'report' as const,
      id: report.id,
      title: about.label,
      reference: report.reference,
      category: report.category,
      urgent: report.urgent,
      since: report.createdAt,
      left: timeLeft(report.createdAt, report.urgent ? URGENT_HOURS : REPORT_HOURS, now),
      href: `/admin/reports/${report.id}`,
      owner: owners.get(report.id),
    })),
    ...checks
      // A second look is for someone other than whoever decided first.
      .filter(({ check }) => !(check.appeal && check.firstDecidedBy === by.id))
      .map(({ check, member, left }) => ({
        kind: 'idCheck' as const,
        id: check.id,
        title: member.firstName,
        urgent: false,
        since: check.submittedAt,
        left,
        href: `/admin/verifications/${check.id}`,
      })),
    ...listings.map(({ listing, left }) => ({
      kind: 'listing' as const,
      id: listing.id,
      title: listing.draft.title,
      urgent: false,
      since: listing.submittedAt ?? now.toISOString(),
      left,
      href: `/admin/listings/${listing.id}`,
    })),
    ...posts.map((post) => ({
      kind: post.kind,
      id: post.id,
      title: post.title,
      urgent: false,
      since: post.createdAt,
      left: until(shiftTimes(post.from, '00:00', '01:00').start, post.createdAt, now),
      href: postHref(post.kind, post.id),
    })),
    ...appeals
      .filter((a) => !a.appeal.decision && !a.blocked)
      .map(({ appeal, name }) => ({
        kind: 'appeal' as const,
        id: appeal.id,
        title: name,
        urgent: false,
        since: appeal.at,
        left: timeLeft(appeal.at, APPEAL_DAYS * 24, now),
        href: '/admin/reports?show=appeals',
      })),
    ...disputes
      .filter((d) => d.status === 'open')
      .map((d) => ({
        kind: 'dispute' as const,
        id: d.id,
        title: stays.find((s) => s.id === d.stayId)?.reference ?? '',
        urgent: false,
        since: d.openedAt,
        left: timeLeft(d.openedAt, DISPUTE_HOURS, now),
        href: `/admin/bookings/${d.stayId}`,
      })),
    ...waiting.map((q) => ({
      kind: 'request' as const,
      id: q.id,
      title: nameOf(q.memberId),
      urgent: false,
      since: q.at,
      left: null,
      href: '/admin/requests',
    })),
  ];
  if (flagged.length > 0) {
    const oldest = flagged.map((f) => f.message.sentAt).sort()[0];
    items.push({
      kind: 'flagged',
      id: 'flagged',
      title: '',
      count: flagged.length,
      urgent: false,
      since: oldest,
      left: timeLeft(oldest, FLAGGED_HOURS, now),
      href: '/admin/flagged',
    });
  }
  // Then by id: the table's pages never repeat or skip a row.
  return items.sort((a, b) => byDeadline(a, b) || a.id.localeCompare(b.id));
}

/**
 * `todo`: hers, nobody's, and an urgent case whose owner is off duty. `late`: past its
 * deadline, whoever has it. `mine`: cases she owns. `others`: cases a colleague has.
 */
export async function getWork(
  by: StaffMember,
  now: Date,
): Promise<{ tabs: Record<WorkTab, WorkItem[]>; onDuty: Set<string> }> {
  const [items, onDuty] = await Promise.all([allWork(by, now), getOnDuty(now)]);
  const taken = (i: WorkItem) => !!i.owner && i.owner !== by.id;
  return {
    onDuty,
    tabs: {
      todo: items.filter((i) => !taken(i) || (i.urgent && !onDuty.has(i.owner!))),
      late: items.filter((i) => i.left && i.left.minutes <= 0),
      mine: items.filter((i) => i.owner === by.id),
      others: items.filter(taken),
    },
  };
}
