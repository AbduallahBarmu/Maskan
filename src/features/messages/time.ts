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
