/** Chat times are shown in Istanbul time until members choose a time zone (Phase 2). */
export const CHAT_TIME_ZONE = 'Europe/Istanbul';

const clock = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: CHAT_TIME_ZONE,
});
const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: CHAT_TIME_ZONE,
});

/** "14:02" today, "12 Dec" before. */
export function chatTime(iso: string, now: Date): string {
  const date = new Date(iso);
  return day.format(date) === day.format(now)
    ? clock.format(date)
    : `${day.format(date)}, ${clock.format(date)}`;
}

const dayKey = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: CHAT_TIME_ZONE,
});
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: CHAT_TIME_ZONE });
const monthDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: CHAT_TIME_ZONE,
});
const chipDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: CHAT_TIME_ZONE,
});

/** Whole days between two moments, by the calendar in Istanbul (0 is the same day). */
function daysBetween(from: Date, to: Date): number {
  const utc = (d: Date) => {
    const [y, m, day] = dayKey.format(d).split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** How long ago, for the conversation list; the list puts it into words. */
export type ListTime =
  | { kind: 'now' }
  | { kind: 'minutes'; count: number }
  | { kind: 'hours'; count: number }
  | { kind: 'yesterday' }
  | { kind: 'text'; text: string };

/** "2m", "1h", "Yesterday", "Mon" within a week, then "Nov 18". */
export function listTime(iso: string, now: Date): ListTime {
  const date = new Date(iso);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return { kind: 'now' };
  if (minutes < 60) return { kind: 'minutes', count: minutes };
  const days = daysBetween(date, now);
  if (days <= 0) return { kind: 'hours', count: Math.floor(minutes / 60) };
  if (days === 1) return { kind: 'yesterday' };
  if (days < 7) return { kind: 'text', text: weekday.format(date) };
  return { kind: 'text', text: monthDay.format(date) };
}

/** The chip between days in a chat: today, yesterday, or "Mon 12 Jan". */
export type DayLabel = { kind: 'today' } | { kind: 'yesterday' } | { kind: 'text'; text: string };

export function dayLabel(iso: string, now: Date): DayLabel {
  const days = daysBetween(new Date(iso), now);
  if (days <= 0) return { kind: 'today' };
  if (days === 1) return { kind: 'yesterday' };
  return { kind: 'text', text: chipDate.format(new Date(iso)) };
}
