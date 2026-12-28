import type { Listing } from '@/types/listing';
import type { Stay, StayStatus } from '@/types/stay';
import { HOST_ANSWER_WINDOW_HOURS } from './booking-rules';
import { addMonths } from './listings';

/** Days before check in that a stay can still be cancelled at no cost, per policy. */
export const FREE_CANCELLATION_DAYS: Record<Listing['cancellation'], number> = {
  flexible: 1,
  moderate: 5,
  strict: 14,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Waiting statuses: the host still has to answer. */
export function isWaiting(status: StayStatus): boolean {
  return status === 'requested' || status === 'question';
}

/**
 * The status to show now. A request nobody answered in time has expired, whatever
 * the stored status says; a confirmed stay whose check out has passed is completed.
 */
export function currentStatus(stay: Stay, now: Date): StayStatus {
  if (isWaiting(stay.status) && stay.expiresAt && now >= new Date(stay.expiresAt)) {
    return 'expired';
  }
  if (stay.status === 'confirmed' && isoDay(now) >= stay.checkOut) return 'completed';
  return stay.status;
}

/** Whole hours left to answer, rounded up, never below 0. */
export function hoursLeft(stay: Stay, now: Date): number {
  if (!stay.expiresAt) return 0;
  return Math.max(0, Math.ceil((Date.parse(stay.expiresAt) - now.getTime()) / HOUR_MS));
}

/** When the clock restarts after a host question, it runs a full window from now. */
export function restartedDeadline(now: Date): Date {
  return new Date(now.getTime() + HOST_ANSWER_WINDOW_HOURS * HOUR_MS);
}

/** Last day she can cancel for free, as an ISO date. */
export function freeCancellationUntil(checkIn: string, policy: Listing['cancellation']): string {
  const day = new Date(`${checkIn}T00:00:00Z`).getTime() - FREE_CANCELLATION_DAYS[policy] * DAY_MS;
  return new Date(day).toISOString().slice(0, 10);
}

export function isInFreeWindow(
  checkIn: string,
  policy: Listing['cancellation'],
  now: Date,
): boolean {
  return isoDay(now) <= freeCancellationUntil(checkIn, policy);
}

/** Coming up while waiting or confirmed; everything else is past. */
export function isUpcoming(status: StayStatus): boolean {
  return isWaiting(status) || status === 'confirmed';
}

export function canWithdraw(status: StayStatus): boolean {
  return isWaiting(status);
}

/** A confirmed stay can be cancelled until she checks in. */
export function canCancel(stay: Stay, now: Date): boolean {
  return currentStatus(stay, now) === 'confirmed' && isoDay(now) < stay.checkIn;
}

/**
 * Around arrival: the day before she gets the reminder; from check in day until she
 * taps "I have arrived" she sees the arrival card.
 */
export function arrivalPhase(stay: Stay, now: Date): 'dayBefore' | 'arrivalDay' | 'arrived' | null {
  if (currentStatus(stay, now) !== 'confirmed') return null;
  if (stay.arrivedAt) return 'arrived';
  const today = isoDay(now);
  if (today === addDays(stay.checkIn, -1)) return 'dayBefore';
  if (today >= stay.checkIn) return 'arrivalDay';
  return null;
}

/** Two date ranges share a night. Check out day is free for the next guest. */
export function overlaps(
  a: { checkIn: string; checkOut: string },
  b: { checkIn: string; checkOut: string },
): boolean {
  return a.checkIn < b.checkOut && b.checkIn < a.checkOut;
}

/**
 * The first free dates of the same length, starting from the wanted check in, that
 * miss every taken range. Used when someone booked her dates first.
 */
export function nextFreeDates(
  wanted: { checkIn: string; checkOut: string },
  taken: ReadonlyArray<{ checkIn: string; checkOut: string }>,
): { checkIn: string; checkOut: string } {
  const nights = Math.round(
    (Date.parse(`${wanted.checkOut}T00:00:00Z`) - Date.parse(`${wanted.checkIn}T00:00:00Z`)) /
      DAY_MS,
  );
  let candidate = { ...wanted };
  for (let i = 0; i < 366; i++) {
    const clash = taken.find((range) => overlaps(candidate, range));
    if (!clash) return candidate;
    candidate = { checkIn: clash.checkOut, checkOut: addDays(clash.checkOut, nights) };
  }
  return candidate;
}

/** The first two free months from the day a room opens, or from today if it is open already. */
export function firstFreeDates(
  availableFrom: string,
  taken: ReadonlyArray<{ checkIn: string; checkOut: string }>,
  today: string,
): { checkIn: string; checkOut: string } {
  const start = availableFrom > today ? availableFrom : today;
  return nextFreeDates({ checkIn: start, checkOut: addMonths(start, 2) }, taken);
}

/** Newest first within a group; coming-up stays soonest first. */
export function groupStays<T extends { stay: Stay; status: StayStatus }>(
  items: T[],
): { upcoming: T[]; past: T[] } {
  const upcoming = items
    .filter((item) => isUpcoming(item.status))
    .sort((a, b) => a.stay.checkIn.localeCompare(b.stay.checkIn));
  const past = items
    .filter((item) => !isUpcoming(item.status))
    .sort((a, b) => b.stay.checkIn.localeCompare(a.stay.checkIn));
  return { upcoming, past };
}

export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return isoDay(new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS));
}

/** The reminder goes out at this hour, by the home's clock, the day before check in. */
export const REMINDER_HOUR = 10;

/** The calendar day it is now in a time zone, as an ISO date. */
export function localDay(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** How far a time zone's clock is ahead of UTC at an instant, in milliseconds. */
function offsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)!.value);
  const wall = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return wall - Math.floor(at.getTime() / 1000) * 1000;
}

/** The instant a time zone's clock shows `hour`:00 on `day` (summer time included). */
export function zonedTime(day: string, hour: number, timeZone: string): Date {
  const wall = Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);
  // Twice: the offset at the guess can differ from the offset at the answer near a change.
  const guess = wall - offsetMs(new Date(wall), timeZone);
  return new Date(wall - offsetMs(new Date(guess), timeZone));
}

/**
 * She has not tapped "I have arrived" by the morning after her check-in day (10:00 by the
 * home's clock): Maskan asks her in the stay chat, while the stay lasts.
 */
export function missedArrival(stay: Stay, now: Date, timeZone: string): boolean {
  if (stay.status !== 'confirmed' || stay.arrivedAt) return false;
  const from = zonedTime(addDays(stay.checkIn, 1), REMINDER_HOUR, timeZone);
  return now >= from && localDay(now, timeZone) < stay.checkOut;
}

/** When the day-before reminder is due: 10:00 by the home's clock, the day before. */
export function reminderTime(checkIn: string, timeZone: string): Date {
  return zonedTime(addDays(checkIn, -1), REMINDER_HOUR, timeZone);
}

/**
 * When each timed job of a stay should run, or null when it has none: the request clock
 * while the host still has to answer (and no report holds it), the reminder while a
 * confirmed stay has not had one.
 */
export function stayJobTimes(
  stay: Stay,
  timeZone: string,
): { clock: Date | null; reminder: Date | null } {
  const clock =
    isWaiting(stay.status) && stay.expiresAt && !stay.heldForReport
      ? new Date(stay.expiresAt)
      : null;
  const reminder =
    stay.status === 'confirmed' && !stay.remindedAt && !stay.arrivedAt
      ? reminderTime(stay.checkIn, timeZone)
      : null;
  return { clock, reminder };
}

/** The request clock ran out with no answer: it expires now. */
export function shouldExpire(stay: Stay, now: Date): boolean {
  const { clock } = stayJobTimes(stay, 'UTC');
  return !!clock && now >= clock;
}

/**
 * The reminder is due and still useful: from 10:00 the day before until check in day
 * begins by the home's clock (on the day itself the arrival card takes over).
 */
export function shouldRemind(stay: Stay, now: Date, timeZone: string): boolean {
  const { reminder } = stayJobTimes(stay, timeZone);
  return !!reminder && now >= reminder && localDay(now, timeZone) < stay.checkIn;
}
