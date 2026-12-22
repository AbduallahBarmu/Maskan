import 'server-only';
import { staffCan } from '@/lib/admin-rules';
import { dutyOf, planShifts, type Duty, type ShiftInput } from '@/lib/shift-rules';
import type { Shift, StaffMember } from '@/types/admin';
import { adminStore } from '../../store/admin';
import { reportStore } from '../../store/reports';
import { audit } from './core';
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
  if (!staffCan(by.role, 'staff')) return null;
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
  if (!staffCan(by.role, 'staff')) return { ok: false, reason: 'notAllowed' };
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
  if (!staffCan(by.role, 'staff')) return { ok: false, reason: 'notAllowed' };
  const shift = (await adminStore().shifts(now)).find((s) => s.id === id);
  if (!shift) return { ok: false, reason: 'notFound' };
  await adminStore().removeShift(id);
  const person = (await adminStore().staff()).find((s) => s.id === shift.staffId);
  await audit(by.id, 'shiftRemoved', person?.name ?? shift.staffId, words(shift), now);
  return { ok: true };
}
