import type { Shift } from '@/types/admin';

/** A staff session ends after 12 hours, so a shift is never longer. */
export const SHIFT_MAX_HOURS = 12;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Istanbul, all year: Türkiye has no summer time. */
const OFFSET = '+03:00';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The day in Istanbul, "2026-12-22". */
export function istanbulDay(at: Date): string {
  return new Date(at.getTime() + 3 * HOUR).toISOString().slice(0, 10);
}

/** The time in Istanbul, "14:05". */
export function istanbulTime(at: Date): string {
  return new Date(at.getTime() + 3 * HOUR).toISOString().slice(11, 16);
}

/** From `from` to `to` in Istanbul on a day. An end at or before the start is the next day. */
export function shiftTimes(day: string, from: string, to: string): { start: string; end: string } {
  const start = Date.parse(`${day}T${from}:00${OFFSET}`);
  const end = Date.parse(`${day}T${to}:00${OFFSET}`);
  return {
    start: new Date(start).toISOString(),
    end: new Date(end > start ? end : end + DAY).toISOString(),
  };
}

export const SHIFT_REPEATS = ['once', 'week', 'month'] as const;
export type ShiftRepeat = (typeof SHIFT_REPEATS)[number];

export interface ShiftInput {
  /** ISO day it starts. */
  day: string;
  from: string;
  to: string;
  /** Once, every day for 7 days, or the same weekday for 4 weeks. */
  repeat: ShiftRepeat;
}

export type ShiftPlan =
  | { ok: true; times: Array<{ start: string; end: string }> }
  | { ok: false; reason: 'invalid' | 'tooLong' | 'past' };

/** The shifts a form asks for. */
export function planShifts(input: ShiftInput, now: Date): ShiftPlan {
  const { day, from, to } = input;
  const valid = DATE.test(day) && !Number.isNaN(Date.parse(day)) && TIME.test(from);
  if (!valid || !TIME.test(to) || from === to) return { ok: false, reason: 'invalid' };
  const first = shiftTimes(day, from, to);
  const length = Date.parse(first.end) - Date.parse(first.start);
  if (length > SHIFT_MAX_HOURS * HOUR) return { ok: false, reason: 'tooLong' };
  if (Date.parse(first.end) <= now.getTime()) return { ok: false, reason: 'past' };
  const [count, every] = { once: [1, 0], week: [7, 1], month: [4, 7] }[input.repeat];
  const later = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY).toISOString();
  return {
    ok: true,
    times: Array.from({ length: count }, (_, n) => ({
      start: later(first.start, n * every),
      end: later(first.end, n * every),
    })),
  };
}

/** Whether any two shifts of one person share time. One may start as another ends. */
export function shiftsOverlap(shifts: ReadonlyArray<Pick<Shift, 'start' | 'end'>>): boolean {
  const sorted = [...shifts].sort((a, b) => a.start.localeCompare(b.start));
  return sorted.some((s, i) => i > 0 && s.start < sorted[i - 1].end);
}

export interface Duty {
  /** On duty now, until then. */
  until?: string;
  /** Not on duty: when her next shift starts. */
  next?: string;
}

/** Whether she is on duty, from her own shifts. Shifts that meet count as one. */
export function dutyOf(shifts: ReadonlyArray<Pick<Shift, 'start' | 'end'>>, now: Date): Duty {
  const at = now.toISOString();
  const sorted = shifts.filter((s) => s.end > at).sort((a, b) => a.start.localeCompare(b.start));
  if (sorted.length === 0) return {};
  if (sorted[0].start > at) return { next: sorted[0].start };
  let until = sorted[0].end;
  for (const s of sorted) if (s.start === until) until = s.end;
  return { until };
}
