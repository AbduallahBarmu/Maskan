import 'server-only';
import { dutyOf } from '@/lib/shift-rules';
import type { StaffMember } from '@/types/admin';
import type { Report } from '@/types/report';
import { adminStore } from '../../store/admin';
import { reportStore } from '../../store/reports';
import { audit, getStaffNames, logCase, may } from './core';

/**
 * One owner per case. Whoever acts on a report first becomes its owner, and other
 * moderators cannot act on it until she hands it over. An admin can always step in, and
 * when the owner is off duty anyone may take the case over, so no case waits for her.
 */

export type OwnerResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'notAllowed' | 'closed' | 'owned' | 'justTaken' };

export const isLive = (r: Report) => r.status === 'open' || r.status === 'investigating';

/** Reports and their owners. Someone who left the staff list owns nothing. */
export async function getOwners(): Promise<Map<string, string>> {
  const [assigned, staff] = await Promise.all([adminStore().assignments(), adminStore().staff()]);
  const ids = new Set(staff.map((s) => s.id));
  return new Map([...assigned].filter(([, staffId]) => ids.has(staffId)));
}

/** Staff ids on duty now. */
export async function getOnDuty(now: Date): Promise<Set<string>> {
  const shifts = await adminStore().shifts(now);
  const ids = new Set(shifts.map((s) => s.staffId));
  return new Set(
    [...ids].filter(
      (id) =>
        dutyOf(
          shifts.filter((s) => s.staffId === id),
          now,
        ).until,
    ),
  );
}

/** Whether a colleague works on one of these reports, so `by` may not act on it. */
export async function workedByOther(by: StaffMember, reportIds: string[]): Promise<boolean> {
  if (await may(by, 'stepIn')) return false;
  const owners = await getOwners();
  return reportIds.some((id) => owners.has(id) && owners.get(id) !== by.id);
}

/** Before acting on a report: it becomes hers if it is nobody's. */
export async function claimCase(
  by: StaffMember,
  reportId: string,
  now: Date,
): Promise<OwnerResult> {
  const report = await reportStore().get(reportId);
  if (!report) return { ok: false, reason: 'notFound' };
  if (await workedByOther(by, [reportId])) return { ok: false, reason: 'owned' };
  if (!isLive(report) || (await getOwners()).has(reportId)) return { ok: true };
  return give(by, report, by.id, now);
}

async function give(
  by: StaffMember,
  report: Report,
  staffId: string | null,
  now: Date,
): Promise<OwnerResult> {
  const from = (await adminStore().assignments()).get(report.id);
  if (from === (staffId ?? undefined)) return { ok: true };
  if (!(await adminStore().assign(report.id, staffId, from))) {
    return { ok: false, reason: 'justTaken' };
  }
  await logCase(report.id, staffId ? 'assigned' : 'released', by.id, now, staffId ?? undefined);
  const name = staffId ? (await getStaffNames())(staffId) : 'Nobody';
  await audit(by.id, 'assigned', report.reference, name, now, { kind: 'report', id: report.id });
  return { ok: true };
}

/** Whether she may change who has a case: hers, nobody's, an absent owner's, or as an admin. */
export async function mayReassign(by: StaffMember, reportId: string, now: Date): Promise<boolean> {
  if (!(await workedByOther(by, [reportId]))) return true;
  return !(await getOnDuty(now)).has((await getOwners()).get(reportId)!);
}

/** Takes a case, hands it to a colleague, or gives it back (`staffId` null). */
export async function assign(
  by: StaffMember,
  id: string,
  staffId: string | null,
  now: Date,
): Promise<OwnerResult> {
  if (!(await may(by, 'reports'))) return { ok: false, reason: 'notAllowed' };
  const report = await reportStore().get(id);
  if (!report) return { ok: false, reason: 'notFound' };
  const to = staffId && (await adminStore().staff()).find((s) => s.id === staffId);
  // Only to someone who can open it.
  if (staffId && (!to || !(await may(to, 'reports')))) return { ok: false, reason: 'notFound' };
  if (!isLive(report)) return { ok: false, reason: 'closed' };
  if (!(await mayReassign(by, id, now))) return { ok: false, reason: 'owned' };
  return give(by, report, staffId, now);
}
