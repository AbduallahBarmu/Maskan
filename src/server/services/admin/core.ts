import 'server-only';
import { notFound } from 'next/navigation';
import { timeLeft, ID_CHECK_HOURS, LISTING_HOURS, URGENT_HOURS } from '@/lib/admin-rules';
import { awaitingReview } from '@/lib/hosting-rules';
import { isStaff } from '@/lib/account-rules';
import type { AuditAction, AuditEntry, StaffMember } from '@/types/admin';
import type { Member } from '@/types/member';
import { adminStore } from '../../store/admin';
import { eventStore } from '../../store/events';
import { messageStore } from '../../store/messages';
import { planStore } from '../../store/plans';
import { reportStore } from '../../store/reports';
import { memberStore } from '../../store/members';
import { stayStore } from '../../store/stays';
import { getAllHostListings } from '../listings';
import { getCurrentMember } from '../session';

/**
 * The admin console's shared pieces (Stage 1.8): who is working, the audit log and the
 * queue counts in the sidebar. Every function that changes something calls `audit`.
 */

export interface StaffViewer {
  member: Member;
  staff: StaffMember;
}

/** The signed-in staff member. Throws for anyone else, so actions are guarded too. */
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

/** Staff names for a page, read once: `staffName(id)` then looks each one up. */
export async function getStaffNames(): Promise<(id: string | undefined) => string> {
  const staff = await adminStore().staff();
  return (id) => {
    if (!id || id === 'system') return 'Maskan';
    return staff.find((s) => s.id === id)?.name ?? id;
  };
}

export function getStaffList(): Promise<StaffMember[]> {
  return adminStore().staff();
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

/** Writes a staff action to the audit log, which nothing can change or delete. */
export async function audit(
  staffId: string,
  action: AuditAction,
  about: string,
  reason: string | undefined,
  now: Date,
): Promise<void> {
  await adminStore().appendAudit({
    id: `aud-${crypto.randomUUID()}`,
    at: now.toISOString(),
    staffId,
    action,
    about,
    reason: reason?.trim() || undefined,
  });
}

export interface AuditFilter {
  staffId?: string;
  action?: AuditAction;
  /** Days back; none for all. */
  days?: number;
  about?: string;
}

export async function getAuditLog(filter: AuditFilter, now: Date): Promise<AuditEntry[]> {
  const since = filter.days ? now.getTime() - filter.days * 86_400_000 : 0;
  const about = filter.about?.trim().toLowerCase();
  return (await adminStore().auditLog())
    .filter(
      (e) =>
        (!filter.staffId || e.staffId === filter.staffId) &&
        (!filter.action || e.action === filter.action) &&
        Date.parse(e.at) >= since &&
        (!about ||
          e.about.toLowerCase().includes(about) ||
          (e.reason ?? '').toLowerCase().includes(about)),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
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
