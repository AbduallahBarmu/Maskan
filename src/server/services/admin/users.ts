import 'server-only';
import { isStaff, type Role } from '@/lib/account-rules';
import { maskContact } from '@/lib/admin-rules';
import { addDays, isoDay } from '@/lib/stay-rules';
import type { AdminNote, StaffMember } from '@/types/admin';
import type { VerificationTier } from '@/types/listing';
import type { Member } from '@/types/member';
import type { Standing } from '@/types/report';
import { adminStore } from '../../store/admin';
import { memberStore } from '../../store/members';
import { messageStore } from '../../store/messages';
import { reportStore } from '../../store/reports';
import { stayStore } from '../../store/stays';
import { deleteAccount } from '../privacy';
import { audit, findMember, may } from './core';

/** Members as the desk sees them: contact masked, never an ID photo (Stage 1.8). */

export interface UserFilter {
  q?: string;
  tier?: VerificationTier;
  status?: Standing | 'pending';
  role?: Extract<Role, 'traveler' | 'host' | 'organizer'>;
  city?: string;
  /** Joined in the last so many days. */
  joinedDays?: number;
}

export interface UserRow {
  member: Member;
  contact: string;
  /** Waiting for her ID check counts as pending, whatever her standing. */
  status: Standing | 'pending';
}

function statusOf(m: Member): UserRow['status'] {
  if (m.standing && m.standing !== 'active') return m.standing;
  return m.verification === 'pending' ? 'pending' : 'active';
}

async function listed(): Promise<Member[]> {
  return (await memberStore().all()).filter((m) => !isStaff(m.roles) && !m.deletedAt);
}

/** The cities members live in, for the filter. */
export async function getUserCities(): Promise<string[]> {
  return [...new Set((await listed()).map((m) => m.city).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export async function getUsers(filter: UserFilter, now: Date): Promise<UserRow[]> {
  const q = filter.q?.trim().toLowerCase();
  const since = filter.joinedDays ? addDays(isoDay(now), -filter.joinedDays) : '';
  return (await listed())
    .map((member) => ({ member, contact: maskContact(member.contact), status: statusOf(member) }))
    .filter(
      ({ member, status }) =>
        (!q ||
          member.firstName.toLowerCase().includes(q) ||
          member.contact.toLowerCase().includes(q) ||
          member.id.toLowerCase().includes(q)) &&
        (!filter.tier || member.tier === filter.tier) &&
        (!filter.status || status === filter.status) &&
        (!filter.role || member.roles.includes(filter.role)) &&
        (!filter.city || member.city === filter.city) &&
        member.memberSince >= since,
    )
    .sort(
      // Then by id: the table's pages never repeat or skip a row.
      (a, b) =>
        b.member.memberSince.localeCompare(a.member.memberSince) ||
        a.member.id.localeCompare(b.member.id),
    );
}

export interface ActivityItem {
  at: string;
  kind:
    'joined' | 'reported' | 'reportedSomeone' | 'stay' | 'messages' | 'hold' | 'ban' | 'idCheck';
  detail?: string;
}

export interface UserRecord extends UserRow {
  activity: ActivityItem[];
  notes: Array<AdminNote & { byName: string }>;
  idCheckId?: string;
  idCheckStatus?: string;
}

export async function getUser(
  id: string,
  staffName: (id: string) => string,
): Promise<UserRecord | null> {
  const member = await memberStore().get(id);
  if (!member || isStaff(member.roles)) return null;
  const activity: ActivityItem[] = [{ at: `${member.memberSince}T00:00:00Z`, kind: 'joined' }];
  for (const r of await reportStore().all()) {
    if (r.subjectId === id)
      activity.push({ at: r.createdAt, kind: 'reported', detail: r.reference });
    if (r.reporterId === id)
      activity.push({ at: r.createdAt, kind: 'reportedSomeone', detail: r.reference });
  }
  for (const s of await stayStore().forGuest(id)) {
    activity.push({ at: s.sentAt, kind: 'stay', detail: s.reference });
  }
  const sent = (await messageStore().all()).flatMap((t) =>
    t.messages.filter((m) => m.senderId === id),
  );
  if (sent.length > 0) {
    activity.push({ at: sent.at(-1)!.sentAt, kind: 'messages', detail: String(sent.length) });
  }
  const admin = adminStore();
  const hold = await admin.decision('hold', id);
  const ban = await admin.decision('ban', id);
  if (hold) activity.push({ at: hold.at, kind: 'hold', detail: hold.caseRef });
  if (ban) activity.push({ at: ban.at, kind: 'ban', detail: ban.caseRef });
  const check = (await admin.idChecks()).find((c) => c.memberId === id);
  if (check) activity.push({ at: check.submittedAt, kind: 'idCheck', detail: check.status });
  return {
    member,
    contact: maskContact(member.contact),
    status: statusOf(member),
    activity: activity.sort((a, b) => b.at.localeCompare(a.at)),
    notes: (await admin.notes(id))
      .map((n) => ({ ...n, byName: staffName(n.by) }))
      .sort((a, b) => b.at.localeCompare(a.at)),
    idCheckId: check?.id,
    idCheckStatus: check?.status,
  };
}

/**
 * Opens her record for a staff member, and logs it: once for each half hour she looks, so
 * a refresh or a saved note does not fill the log.
 */
export async function openRecord(
  by: StaffMember,
  id: string,
  staffName: (id: string) => string,
  now: Date,
): Promise<UserRecord | null> {
  if (!(await may(by, 'members'))) return null;
  const record = await getUser(id, staffName);
  if (!record) return null;
  await adminStore().appendAudit({
    id: `aud-open-${by.id}-${id}-${Math.floor(now.getTime() / 1_800_000)}`,
    at: now.toISOString(),
    staffId: by.id,
    action: 'openedRecord',
    about: record.member.firstName,
    link: { kind: 'member', id },
  });
  return record;
}

export type UserResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'empty' | 'notAllowed' | 'notVerified' | 'upcomingStays' };

export async function addNote(
  by: StaffMember,
  id: string,
  text: string,
  now: Date,
): Promise<UserResult> {
  if (!(await may(by, 'members'))) return { ok: false, reason: 'notAllowed' };
  const member = await findMember(id);
  if (!member) return { ok: false, reason: 'notFound' };
  if (!text.trim()) return { ok: false, reason: 'empty' };
  await adminStore().addNote({
    memberId: id,
    by: by.id,
    at: now.toISOString(),
    text: text.trim().slice(0, 1000),
  });
  await audit(by.id, 'note', member.firstName, undefined, now, { kind: 'member', id });
  return { ok: true };
}

/** Admins only. Trusted needs a passed ID check. Removing Trusted drops her to Verified. */
export async function changeTier(
  by: StaffMember,
  id: string,
  tier: Exclude<VerificationTier, 'pending'>,
  reason: string,
  now: Date,
): Promise<UserResult> {
  if (!(await may(by, 'tier'))) return { ok: false, reason: 'notAllowed' };
  const member = await findMember(id);
  if (!member) return { ok: false, reason: 'notFound' };
  if (member.verification !== 'verified') return { ok: false, reason: 'notVerified' };
  if (!reason.trim()) return { ok: false, reason: 'empty' };
  if (member.tier === tier) return { ok: true };
  await memberStore().update(id, { tier });
  await audit(
    by.id,
    'tier',
    member.firstName,
    `${tier === 'trusted' ? 'Trusted' : 'Verified'}: ${reason}`,
    now,
    { kind: 'member', id },
  );
  return { ok: true };
}

/** Logs it; the action then ends her sessions (endSessions, src/server/auth). */
export async function signOutEverywhere(
  by: StaffMember,
  id: string,
  now: Date,
): Promise<UserResult> {
  if (!(await may(by, 'hold'))) return { ok: false, reason: 'notAllowed' };
  const member = await findMember(id);
  if (!member) return { ok: false, reason: 'notFound' };
  await audit(by.id, 'signOutAll', member.firstName, undefined, now, { kind: 'member', id });
  return { ok: true };
}

/** Admins only, at her request. Refused while a stay is still to come, as for her. */
export async function deleteForMember(by: StaffMember, id: string, now: Date): Promise<UserResult> {
  if (!(await may(by, 'deleteAccount'))) return { ok: false, reason: 'notAllowed' };
  const member = await memberStore().get(id);
  if (!member || isStaff(member.roles) || member.deletedAt)
    return { ok: false, reason: 'notFound' };
  const result = await deleteAccount(member, now);
  if (!result.ok) return { ok: false, reason: 'upcomingStays' };
  await audit(by.id, 'deletedAccount', member.firstName, 'Her request', now, {
    kind: 'member',
    id,
  });
  return { ok: true };
}
