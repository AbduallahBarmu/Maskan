import { ACCOUNT_MODES, type Role } from './account-rules';
import { istanbulDay, istanbulTime } from './shift-rules';
import type { Announcement, Audience } from '@/types/announcement';

export const NEWS_TITLE_MAX = 80;
export const NEWS_BODY_MAX = 1000;

export type AnnouncementState = 'scheduled' | 'live' | 'ended' | 'withdrawn';

export function stateOf(
  a: Pick<Announcement, 'startsAt' | 'endsAt' | 'withdrawnAt'>,
  now: Date,
): AnnouncementState {
  if (a.withdrawnAt) return 'withdrawn';
  if (a.endsAt && Date.parse(a.endsAt) <= now.getTime()) return 'ended';
  return Date.parse(a.startsAt) > now.getTime() ? 'scheduled' : 'live';
}

/** Whether it is meant for a woman with these roles. With none yet she counts as a guest. */
export function isFor(audience: Audience, roles: readonly Role[]): boolean {
  if (audience === 'everyone' || roles.includes(audience)) return true;
  return audience === 'traveler' && !ACCOUNT_MODES.some((mode) => roles.includes(mode));
}

export interface AnnouncementInput {
  title: string;
  body: string;
  audience: Audience;
  important: boolean;
  /** Istanbul day and time; both empty for now. */
  day: string;
  time: string;
  /** The last day it shows, Istanbul; empty for no end. */
  lastDay: string;
}

export type AnnouncementError = 'title' | 'body' | 'start' | 'past' | 'end';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const at = (day: string, time: string) => Date.parse(`${day}T${time}:00+03:00`);

/** When it starts and ends, or what to correct. */
export function checkAnnouncement(
  input: AnnouncementInput,
  now: Date,
): { ok: true; startsAt: string; endsAt?: string } | { ok: false; reason: AnnouncementError } {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || title.length > NEWS_TITLE_MAX) return { ok: false, reason: 'title' };
  if (!body || body.length > NEWS_BODY_MAX) return { ok: false, reason: 'body' };
  let start = now.getTime();
  if (input.day || input.time) {
    if (!DATE.test(input.day) || !TIME.test(input.time)) return { ok: false, reason: 'start' };
    start = at(input.day, input.time);
    if (Number.isNaN(start)) return { ok: false, reason: 'start' };
    // The minute she chose may have begun while she was writing.
    const minute = at(istanbulDay(now), istanbulTime(now));
    if (start < minute) return { ok: false, reason: 'past' };
  }
  const startsAt = new Date(start).toISOString();
  if (!input.lastDay) return { ok: true, startsAt };
  // Through the end of that day.
  const end = DATE.test(input.lastDay) ? at(input.lastDay, '00:00') + 86_400_000 : NaN;
  if (Number.isNaN(end) || end <= start) return { ok: false, reason: 'end' };
  return { ok: true, startsAt, endsAt: new Date(end).toISOString() };
}
