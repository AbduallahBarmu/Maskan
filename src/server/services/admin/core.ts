import 'server-only';
import { notFound } from 'next/navigation';
import { timeLeft, ID_CHECK_HOURS, LISTING_HOURS, URGENT_HOURS } from '@/lib/admin-rules';
import { awaitingReview } from '@/lib/hosting-rules';
import { istanbulDay } from '@/lib/shift-rules';
import { isStaff } from '@/lib/account-rules';
import { staffAllowed, type StaffAction } from '@/lib/role-permissions';
import type {
  AuditAction,
  AuditEntry,
  AuditLink,
  CaseEvent,
  CaseEventKind,
  StaffMember,
} from '@/types/admin';
import type { Member } from '@/types/member';
import { adminStore } from '../../store/admin';
import { eventStore } from '../../store/events';
import { messageStore } from '../../store/messages';
import { planStore } from '../../store/plans';
import { reportStore } from '../../store/reports';
import { memberStore } from '../../store/members';
import { stayStore } from '../../store/stays';
import { getAllHostListings } from '../listings';
import { getCheckedStaff, getCurrentMember } from '../session';

/**
 * The admin console's shared pieces (Stage 1.8): who is working, the audit log and the
 * queue counts in the sidebar. Every function that changes something calls `audit`.
 */

export interface StaffViewer {
  member: Member;
  staff: StaffMember;
}

/**
 * The staff member using the console. The staff list owns her role and shift: an account
 * with a staff role that is not on the list gets "not found", never a made-up shift. Staff
 * are added with `npm run staff:add` (scripts/staff-add.ts).
 */
export async function getStaffViewer(): Promise<StaffViewer> {
  const member = await getCurrentMember('staff');
  const found = (await adminStore().staff()).find((s) => s.id === member.id);
  if (!found) notFound();
  return { member, staff: found };
}

export type Powers = (action: StaffAction) => boolean;

/**
 * What she may do now, by her role and the owner's settings. Read each time, never kept:
 * a change on the Roles page applies from her next click.
 */
export async function powersOf(by: Pick<StaffMember, 'role'>): Promise<Powers> {
  const changes = await adminStore().permissionChanges();
  return (action) => staffAllowed(by.role, action, changes);
}

export async function may(by: Pick<StaffMember, 'role'>, action: StaffAction): Promise<boolean> {
  return (await powersOf(by))(action);
}

/**
 * As getStaffViewer, for a page or part only some may see: any one of `actions` is enough,
 * and others get "not found".
 */
export async function requireStaff(
  ...actions: StaffAction[]
): Promise<StaffViewer & { can: Powers }> {
  const viewer = await getStaffViewer();
  const can = await powersOf(viewer.staff);
  if (!actions.some(can)) notFound();
  return { ...viewer, can };
}

/** For the routes that send private files: checked staff who may do it, or null. */
export async function checkedStaffWho(action: StaffAction): Promise<StaffMember | null> {
  const member = await getCheckedStaff();
  const staff = member && (await adminStore().staff()).find((s) => s.id === member.id);
  return staff && (await may(staff, action)) ? staff : null;
}

/**
 * The member an account action is about. Never a staff account: those are not held, banned,
 * warned or signed out from here, whoever asks.
 */
export async function findMember(id: string): Promise<Member | undefined> {
  const member = await memberStore().get(id);
  return member && !member.deletedAt && !isStaff(member.roles) ? member : undefined;
}

/** First names for a page, by member id. */
export function getMemberNames(ids: string[]) {
  return memberNames(ids);
}

/** Whether an admin or owner made a decision, on the staff still or not. */
export async function madeByAdmin(staffId: string): Promise<boolean> {
  const role = (await adminStore().everyStaff()).find((s) => s.id === staffId)?.role;
  return !!role && role !== 'moderator';
}

/** Staff names for a page, read once: `staffName(id)` then looks each one up. */
export async function getStaffNames(): Promise<(id: string | undefined) => string> {
  const staff = await adminStore().everyStaff();
  return (id) => {
    if (!id || id === 'system') return 'Maskan';
    return staff.find((s) => s.id === id)?.name ?? id;
  };
}

export function getStaffList(): Promise<StaffMember[]> {
  return adminStore().staff();
}

/** Also who left: the audit log still filters by her. */
export function getEveryStaff(): Promise<StaffMember[]> {
  return adminStore().everyStaff();
}

export async function memberName(id: string | undefined): Promise<string> {
  return id ? ((await memberStore().get(id))?.firstName ?? '') : '';
}

/** First names for a list, read in one go: `nameOf(id)` then looks each one up. */
export async function memberNames(
  ids: Iterable<string | undefined>,
): Promise<(id: string | undefined) => string> {
  const found = await memberStore().getMany(ids);
  return (id) => (id ? (found.get(id)?.firstName ?? '') : '');
}

/** Members, never staff. */
export async function realMembers(): Promise<Member[]> {
  return (await memberStore().all()).filter((m) => !isStaff(m.roles));
}

/**
 * Whether words meant for a member name a woman who reported her. The one thing staff must
 * never tell her, so every message to an account is checked before it is sent.
 */
export async function namesReporter(memberId: string, text: string): Promise<boolean> {
  const reporters = (await reportStore().all())
    .filter((r) => r.subjectId === memberId)
    .map((r) => r.reporterId);
  if (reporters.length === 0) return false;
  const found = await memberStore().getMany([memberId, ...reporters]);
  const own = found.get(memberId)?.firstName.toLowerCase();
  return reporters.some((id) => {
    const name = found.get(id)?.firstName;
    if (!name || name.toLowerCase() === own) return false;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(text);
  });
}

/** Writes a staff action to the audit log, which nothing can change or delete. */
export async function audit(
  staffId: string,
  action: AuditAction,
  about: string,
  reason: string | undefined,
  now: Date,
  link?: AuditLink,
): Promise<void> {
  await adminStore().appendAudit({
    id: `aud-${crypto.randomUUID()}`,
    at: now.toISOString(),
    staffId,
    action,
    about,
    reason: reason?.trim() || undefined,
    link,
  });
}

/** Adds a line to a report's action chain; the first one starts it at "received". */
export async function logCase(
  reportId: string,
  kind: CaseEventKind,
  by: string | undefined,
  now: Date,
  detail?: string,
) {
  const events: CaseEvent[] = [];
  if (!(await adminStore().caseHistory()).has(reportId)) {
    const received = (await reportStore().get(reportId))?.createdAt ?? now.toISOString();
    events.push({ at: received, kind: 'received' });
  }
  events.push({ at: now.toISOString(), kind, by, detail });
  await adminStore().addCaseEvents(reportId, events);
}

export interface AuditFilter {
  staffId?: string;
  action?: AuditAction;
  /** First and last day, Istanbul time, "YYYY-MM-DD". */
  from?: string;
  to?: string;
  about?: string;
}

export async function getAuditLog(filter: AuditFilter): Promise<AuditEntry[]> {
  const about = filter.about?.trim().toLowerCase();
  return (
    (await adminStore().auditLog())
      .filter(
        (e) =>
          (!filter.staffId || e.staffId === filter.staffId) &&
          (!filter.action || e.action === filter.action) &&
          (!filter.from || istanbulDay(new Date(e.at)) >= filter.from) &&
          (!filter.to || istanbulDay(new Date(e.at)) <= filter.to) &&
          (!about ||
            e.about.toLowerCase().includes(about) ||
            (e.reason ?? '').toLowerCase().includes(about)),
      )
      // Then by id: the table's pages never repeat or skip a row.
      .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
  );
}

/** Flagged messages nobody has looked at yet. */
export async function openFlaggedMessages() {
  const cleared = await adminStore().clearedFlags();
  return (await messageStore().all()).flatMap((thread) =>
    thread.messages
      .filter((m) => (m.flags?.length ?? 0) > 0 && !m.removedAt && !cleared.has(m.id))
      .map((message) => ({ thread, message })),
  );
}

export interface QueueCounts {
  urgentReports: number;
  openReports: number;
  idChecks: number;
  listings: number;
  disputes: number;
  flagged: number;
  appeals: number;
  events: number;
  plans: number;
  /** Asked by moderators, waiting for an admin. */
  requests: number;
}

export async function getQueueCounts(): Promise<QueueCounts> {
  const open = (await reportStore().all()).filter(
    (r) => r.status === 'open' || r.status === 'investigating',
  );
  return {
    urgentReports: open.filter((r) => r.urgent).length,
    openReports: open.length,
    idChecks: (await adminStore().idChecks()).filter((c) => c.status === 'waiting').length,
    listings: (await getAllHostListings()).filter(awaitingReview).length,
    disputes: (await adminStore().disputes()).filter((d) => d.status === 'open').length,
    flagged: (await openFlaggedMessages()).length,
    appeals: (await reportStore().appeals()).filter((a) => !a.decision).length,
    events: (await eventStore().all()).filter((e) => e.state === 'underReview').length,
    plans: (await planStore().all()).filter((p) => p.state === 'underReview' && !p.cancelled)
      .length,
    requests: (await adminStore().requests()).filter((q) => q.status === 'waiting').length,
  };
}

/** The oldest item's time left in each queue, for the overview cards. */
export async function getOldest(now: Date) {
  const urgent = (await reportStore().all())
    .filter((r) => r.urgent && (r.status === 'open' || r.status === 'investigating'))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  const check = (await adminStore().idChecks())
    .filter((c) => c.status === 'waiting')
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))[0];
  const listing = (await getAllHostListings())
    .filter((l) => awaitingReview(l) && l.submittedAt)
    .sort((a, b) => a.submittedAt!.localeCompare(b.submittedAt!))[0];
  const flaggedToday = (await openFlaggedMessages()).filter(
    ({ message }) => now.getTime() - Date.parse(message.sentAt) < 86_400_000,
  ).length;
  return {
    urgent: urgent ? timeLeft(urgent.createdAt, URGENT_HOURS, now) : null,
    idCheck: check ? Math.floor((now.getTime() - Date.parse(check.submittedAt)) / 3_600_000) : null,
    listing: listing?.submittedAt
      ? Math.floor((now.getTime() - Date.parse(listing.submittedAt)) / 3_600_000)
      : null,
    flaggedToday,
    hours: { idCheck: ID_CHECK_HOURS, listing: LISTING_HOURS },
  };
}

/** A case (RPT-0003) or booking (MSK-0995) number, to its console page. */
export async function findByReference(query: string): Promise<string | null> {
  const upper = query.trim().toUpperCase();
  const report = (await reportStore().all()).find((r) => r.reference === upper);
  if (report) return `/admin/reports/${report.id}`;
  const stay = (await stayStore().all()).find((s) => s.reference === upper);
  return stay ? `/admin/bookings/${stay.id}` : null;
}
