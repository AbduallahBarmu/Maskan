import { istanbulDay } from '@/lib/shift-rules';

/** "22:00" for today, "Thu 24 Dec, 09:00" for another day, in Istanbul. */
export function shiftTime(iso: string, now: Date): string {
  const at = new Date(iso);
  const today = istanbulDay(at) === istanbulDay(now);
  return new Intl.DateTimeFormat('en-GB', {
    ...(!today && { weekday: 'short', day: 'numeric', month: 'short' }),
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul',
  }).format(at);
}

/** "Thu 24 Dec, 14:00 – 22:00". */
export function shiftSpan({ start, end }: { start: string; end: string }): string {
  const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'Europe/Istanbul' }).format(
      new Date(iso),
    );
  const time = { hour: '2-digit', minute: '2-digit' } as const;
  const day = format(start, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${format(start, time)} – ${format(end, time)}`;
}
