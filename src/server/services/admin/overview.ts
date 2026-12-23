import 'server-only';
import { istanbulDay } from '@/lib/shift-rules';
import type { StaffRole } from '@/types/admin';
import { adminStore } from '../../store/admin';
import { reportStore } from '../../store/reports';
import { stayStore } from '../../store/stays';
import { getSearchableListings } from '../listings';
import { realMembers } from './core';
import { averageFirstAnswer, inside } from './reports';
import { getDuty } from './staff';

const WEEK = 7 * 86_400_000;

export interface WeekNumbers {
  joined: number;
  verified: number;
  stays: number;
  reports: number;
  incidents: number;
  /** Minutes; null when no urgent report was answered. */
  firstAnswer: number | null;
}

/** What happened in the 7 days up to `to`. Days are Istanbul days. */
async function weekUpTo(to: Date): Promise<WeekNumbers> {
  const from = new Date(to.getTime() - WEEK);
  const [first, last] = [istanbulDay(from), istanbulDay(to)];
  // The day it starts on belongs to the week before, so no day counts twice.
  const onDay = (day: string | undefined) => !!day && day > first && day <= last;
  const [members, stays, reports, incidents, firstAnswer] = await Promise.all([
    realMembers(),
    stayStore().all(),
    reportStore().all(),
    adminStore().incidents(),
    averageFirstAnswer(from, to),
  ]);
  const sent = reports.filter((r) => inside(r.createdAt, from, to));
  return {
    joined: members.filter((m) => onDay(m.memberSince)).length,
    verified: members.filter((m) => m.verification === 'verified' && onDay(m.checkedOn)).length,
    stays: stays.filter((s) => s.status === 'completed' && onDay(s.checkOut)).length,
    reports: sent.length,
    incidents: sent.filter((r) => incidents.has(r.id)).length,
    firstAnswer,
  };
}

/** The overview's numbers: the last 7 days beside the 7 before, and what is live now. */
export async function getPlatformNumbers(now: Date) {
  const [thisWeek, lastWeek, live] = await Promise.all([
    weekUpTo(now),
    weekUpTo(new Date(now.getTime() - WEEK)),
    getSearchableListings(),
  ]);
  return { thisWeek, lastWeek, liveListings: live.length };
}

export interface OnDuty {
  id: string;
  name: string;
  role: StaffRole;
  until: string;
}

/** Who is on duty now, and who comes next. For all staff: they hand cases to each other. */
export async function getDutyBoard(
  now: Date,
): Promise<{ onDuty: OnDuty[]; next: { name: string; at: string } | null }> {
  const people = await Promise.all(
    (await adminStore().staff()).map(async (s) => ({ ...s, duty: await getDuty(s.id, now) })),
  );
  const shifts = (await adminStore().shifts(now))
    .filter((s) => Date.parse(s.start) > now.getTime())
    .sort((a, b) => a.start.localeCompare(b.start));
  const next = shifts.find((s) => people.some((p) => p.id === s.staffId));
  return {
    onDuty: people
      .flatMap(({ id, name, role, duty }) =>
        duty.until ? [{ id, name, role, until: duty.until }] : [],
      )
      .sort((a, b) => a.until.localeCompare(b.until) || a.name.localeCompare(b.name)),
    next: next ? { name: people.find((p) => p.id === next.staffId)!.name, at: next.start } : null,
  };
}
