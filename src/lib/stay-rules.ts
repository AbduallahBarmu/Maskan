import type { Listing } from '@/types/listing';
import type { Stay, StayStatus } from '@/types/stay';
import { HOST_ANSWER_WINDOW_HOURS } from './booking-rules';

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
