import 'server-only';
import { isStaff } from '@/lib/account-rules';
import { awaitingReview } from '@/lib/hosting-rules';
import { dutyOf, planShifts, type Duty, type ShiftInput } from '@/lib/shift-rules';
import { isoDay } from '@/lib/stay-rules';
import type { Shift, StaffMember, StaffRole } from '@/types/admin';
import { adminStore } from '../../store/admin';
import { eventStore } from '../../store/events';
import { memberStore } from '../../store/members';
import { planStore } from '../../store/plans';
import { reportStore } from '../../store/reports';
import { getAllHostListings } from '../listings';
import { upcomingStays } from '../privacy';
import { audit, logCase, may } from './core';
import { getOwners, isLive } from './ownership';

/** The safety desk's people and their shifts. Everyone sees her own; admins plan them. */

export async function getDuty(staffId: string, now: Date): Promise<Duty> {
  return dutyOf(
    (await adminStore().shifts(now)).filter((s) => s.staffId === staffId),
    now,
  );
}

export interface TeamMember {
  staff: StaffMember;
  duty: Duty;
  /** Not over yet, earliest first. */
  shifts: Shift[];
  openCases: number;
}

/** Admins only; null for a moderator. On duty first, then by name. */
export async function getTeam(by: StaffMember, now: Date): Promise<TeamMember[] | null> {
  if (!(await may(by, 'staff'))) return null;
  const [staff, shifts, owners, reports] = await Promise.all([
    adminStore().staff(),
    adminStore().shifts(now),
    getOwners(),
    reportStore().all(),
  ]);
  const live = reports.filter(isLive);
  return staff
    .map((s) => {
      const hers = shifts.filter((x) => x.staffId === s.id);
      return {
        staff: s,
        duty: dutyOf(hers, now),
        shifts: hers,
        openCases: live.filter((r) => owners.get(r.id) === s.id).length,
      };
    })
    .sort(
      (a, b) =>
        Number(!a.duty.until) - Number(!b.duty.until) || a.staff.name.localeCompare(b.staff.name),
    );
}

export type ShiftResult =
  | { ok: true }
  | { ok: false; reason: 'notAllowed' | 'notFound' | 'invalid' | 'tooLong' | 'past' | 'overlap' };

/** As the audit log shows it: "22 Dec, 14:00 to 22:00". */
function words(shift: Pick<Shift, 'start' | 'end'>): string {
  const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'Europe/Istanbul' }).format(
      new Date(iso),
    );
  const time = { hour: '2-digit', minute: '2-digit' } as const;
  const day = format(shift.start, { day: 'numeric', month: 'short' });
  return `${day}, ${format(shift.start, time)} to ${format(shift.end, time)}`;
}

/** Plans one shift, or a repeated one: all of them, or none if one overlaps. */
export async function addShifts(
  by: StaffMember,
  staffId: string,
  input: ShiftInput,
  now: Date,
): Promise<ShiftResult> {
  if (!(await may(by, 'staff'))) return { ok: false, reason: 'notAllowed' };
  const person = (await adminStore().staff()).find((s) => s.id === staffId);
  if (!person) return { ok: false, reason: 'notFound' };
  const plan = planShifts(input, now);
  if (!plan.ok) return plan;
  const shifts = plan.times.map((time) => ({
    id: `shift-${crypto.randomUUID()}`,
    staffId,
    ...time,
    addedBy: by.id,
  }));
  if (!(await adminStore().addShifts(staffId, shifts))) return { ok: false, reason: 'overlap' };
  const repeat = { once: '', week: ', every day for 7 days', month: ', weekly for 4 weeks' };
  await audit(by.id, 'shiftAdded', person.name, words(shifts[0]) + repeat[input.repeat], now);
  return { ok: true };
}

/** Removes a shift that is not over. One that is over stays, as it was. */
export async function removeShift(by: StaffMember, id: string, now: Date): Promise<ShiftResult> {
  if (!(await may(by, 'staff'))) return { ok: false, reason: 'notAllowed' };
  const shift = (await adminStore().shifts(now)).find((s) => s.id === id);
  if (!shift) return { ok: false, reason: 'notFound' };
  await adminStore().removeShift(id);
  const person = (await adminStore().staff()).find((s) => s.id === shift.staffId);
  await audit(by.id, 'shiftRemoved', person?.name ?? shift.staffId, words(shift), now);
  return { ok: true };
}

// ----- Who is on the staff

/** The staff permission needed to add, change or remove someone with this role. */
const powerOver = (role: StaffRole) => (role === 'moderator' ? 'staff' : 'manageAdmins');

/** As the audit log and the pages name them. */
const ROLE_WORDS: Record<StaffRole, string> = {
  owner: 'Owner',
  supervisor: 'Admin',
  moderator: 'Moderator',
};
export const STAFF_NAME_MAX = 40;

export type StaffChange =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'notAllowed'
        | 'notFound'
        | 'name'
        | 'noAccount'
        | 'alreadyStaff'
        | 'notActive'
        | 'notVerified'
        | 'stillActive'
        | 'self'
        | 'lastOwner';
    };

/** Staff cannot use the member side, so nobody may be left waiting for her there. */
async function stillActive(memberId: string, now: Date): Promise<boolean> {
  if ((await upcomingStays(memberId, now)) > 0) return true;
  const today = isoDay(now);
  const [listings, plans, events] = await Promise.all([
    getAllHostListings(),
    planStore().forMember(memberId),
    eventStore().all(),
  ]);
  return (
    listings.some((l) => l.hostId === memberId && (l.state === 'live' || awaitingReview(l))) ||
    plans.some(
      (p) =>
        p.posterId === memberId && !p.cancelled && p.state !== 'rejected' && p.endDate >= today,
    ) ||
    events.some(
      (e) =>
        e.organizerId === memberId &&
        (e.state === 'live' || e.state === 'underReview') &&
        e.date >= today,
    )
  );
}

/**
 * Puts a member on the staff. She signed up and passed her ID check first, like every
 * member; the first time she opens the console she sets up her authenticator.
 */
export async function addStaff(
  by: StaffMember,
  input: { contact: string; name: string; role: StaffRole },
  now: Date,
): Promise<StaffChange> {
  if (!(await may(by, powerOver(input.role)))) return { ok: false, reason: 'notAllowed' };
  const name = input.name.trim();
  if (!name || name.length > STAFF_NAME_MAX) return { ok: false, reason: 'name' };
  const member = await memberStore().findByContact(input.contact);
  if (!member || member.deletedAt) return { ok: false, reason: 'noAccount' };
  if (isStaff(member.roles)) return { ok: false, reason: 'alreadyStaff' };
  if ((member.standing ?? 'active') !== 'active') return { ok: false, reason: 'notActive' };
  if (member.verification !== 'verified') return { ok: false, reason: 'notVerified' };
  if (await stillActive(member.id, now)) return { ok: false, reason: 'stillActive' };
  // Her shifts, planned on this page, say when she is on duty.
  await adminStore().saveStaff({ id: member.id, name, role: input.role, dutyUntil: '17:00' });
  await audit(by.id, 'staffAdded', name, ROLE_WORDS[input.role], now);
  return { ok: true };
}

/** Gives someone another role. Only an owner: every change makes or unmakes an admin. */
export async function changeStaffRole(
  by: StaffMember,
  id: string,
  role: StaffRole,
  now: Date,
): Promise<StaffChange> {
  if (!(await may(by, 'manageAdmins'))) return { ok: false, reason: 'notAllowed' };
  if (id === by.id) return { ok: false, reason: 'self' };
  const person = (await adminStore().staff()).find((s) => s.id === id);
  if (!person) return { ok: false, reason: 'notFound' };
  if (person.role === role) return { ok: true };
  const before = ROLE_WORDS[person.role];
  if (!(await adminStore().saveStaff({ ...person, role }))) {
    return { ok: false, reason: 'lastOwner' };
  }
  await audit(by.id, 'staffChanged', person.name, `${before} → ${ROLE_WORDS[role]}`, now);
  return { ok: true };
}

/** Takes someone off the staff: signed out at once, and her open cases go to the team. */
export async function removeStaff(by: StaffMember, id: string, now: Date): Promise<StaffChange> {
  const person = (await adminStore().staff()).find((s) => s.id === id);
  if (!(await may(by, person ? powerOver(person.role) : 'staff'))) {
    return { ok: false, reason: 'notAllowed' };
  }
  if (!person) return { ok: false, reason: 'notFound' };
  if (id === by.id) return { ok: false, reason: 'self' };
  const removed = await adminStore().removeStaff(id, now);
  if (!removed.ok) return removed;
  for (const reportId of removed.cases) await logCase(reportId, 'released', by.id, now);
  await audit(
    by.id,
    'staffRemoved',
    person.name,
    `${ROLE_WORDS[person.role]}; open cases given back: ${removed.cases.length}`,
    now,
  );
  return { ok: true };
}
