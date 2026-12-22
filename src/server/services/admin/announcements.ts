import 'server-only';
import {
  checkAnnouncement,
  isFor,
  stateOf,
  type AnnouncementError,
  type AnnouncementInput,
  type AnnouncementState,
} from '@/lib/announcement-rules';
import { istanbulDay, istanbulTime } from '@/lib/shift-rules';
import type { StaffMember } from '@/types/admin';
import { AUDIENCES, type Announcement, type Audience } from '@/types/announcement';
import { announcementStore } from '../../store/announcements';
import { audit, may, realMembers } from './core';

/** Announcements: news that admins write to all members, or to those with one role. */

export interface AnnouncementRow {
  announcement: Announcement;
  state: AnnouncementState;
}

/** Admins only; null for a moderator. The one that starts last first. */
export async function getAnnouncements(
  by: StaffMember,
  now: Date,
): Promise<AnnouncementRow[] | null> {
  if (!(await may(by, 'announce'))) return null;
  return (await announcementStore().all()).map((announcement) => ({
    announcement,
    state: stateOf(announcement, now),
  }));
}

/** Members who may still read: not deleted, not banned. */
async function readers() {
  return (await realMembers()).filter((m) => !m.deletedAt && m.standing !== 'banned');
}

/** One of them, with how many it is for and how many of those read it. */
export async function getAnnouncement(
  by: StaffMember,
  id: string,
  now: Date,
): Promise<(AnnouncementRow & { people: number; read: number }) | null> {
  if (!(await may(by, 'announce'))) return null;
  const announcement = await announcementStore().get(id);
  if (!announcement) return null;
  const [members, opened] = await Promise.all([readers(), announcementStore().readersOf(id)]);
  const hers = members.filter((m) => isFor(announcement.audience, m.roles));
  return {
    announcement,
    state: stateOf(announcement, now),
    people: hers.length,
    read: hers.filter((m) => opened.includes(m.id)).length,
  };
}

/** How many women each choice reaches now, for the form. */
export async function audienceSizes(): Promise<Record<Audience, number>> {
  const members = await readers();
  return Object.fromEntries(
    AUDIENCES.map((audience) => [audience, members.filter((m) => isFor(audience, m.roles)).length]),
  ) as Record<Audience, number>;
}

const AUDIENCE_WORDS: Record<Audience, string> = {
  everyone: 'everyone',
  traveler: 'guests',
  host: 'hosts',
  organizer: 'organizers',
};

const when = (iso: string) => {
  const at = new Date(iso);
  return `${istanbulDay(at)} ${istanbulTime(at)}`;
};

export type AnnounceResult =
  { ok: true; id: string } | { ok: false; reason: 'notAllowed' | AnnouncementError };

export async function announce(
  by: StaffMember,
  input: AnnouncementInput,
  now: Date,
): Promise<AnnounceResult> {
  if (!(await may(by, 'announce'))) return { ok: false, reason: 'notAllowed' };
  const checked = checkAnnouncement(input, now);
  if (!checked.ok) return checked;
  const { startsAt, endsAt } = checked;
  const id = `ann-${crypto.randomUUID()}`;
  const title = input.title.trim();
  await announcementStore().add({
    id,
    title,
    body: input.body.trim(),
    audience: input.audience,
    important: input.important,
    by: by.id,
    createdAt: now.toISOString(),
    startsAt,
    endsAt,
  });
  const details = [
    `For ${AUDIENCE_WORDS[input.audience]}`,
    `from ${when(startsAt)}`,
    ...(endsAt ? [`until ${when(endsAt)}`] : []),
    ...(input.important ? ['on Home'] : []),
  ];
  await audit(by.id, 'announced', title, details.join(', '), now, { kind: 'announcement', id });
  return { ok: true, id };
}

export type WithdrawResult =
  { ok: true } | { ok: false; reason: 'notAllowed' | 'notFound' | 'closed' };

/** Takes it out of every member's news at once. It stays here, as it was written. */
export async function withdrawAnnouncement(
  by: StaffMember,
  id: string,
  now: Date,
): Promise<WithdrawResult> {
  if (!(await may(by, 'announce'))) return { ok: false, reason: 'notAllowed' };
  const found = await announcementStore().get(id);
  if (!found) return { ok: false, reason: 'notFound' };
  if (stateOf(found, now) === 'ended') return { ok: false, reason: 'closed' };
  if (!(await announcementStore().withdraw(id, by.id, now.toISOString()))) {
    return { ok: false, reason: 'closed' };
  }
  await audit(by.id, 'withdrewNews', found.title, undefined, now, { kind: 'announcement', id });
  return { ok: true };
}
