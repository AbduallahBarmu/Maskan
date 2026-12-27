import { addDays, overlaps } from './stay-rules';

/** Nights from check in up to, not including, check out. */
export interface DateRange {
  checkIn: string;
  checkOut: string;
}

/** The dates she is choosing. Empty strings while not chosen. */
export type ChosenDates = DateRange;

/**
 * Taken nights as the fewest ranges, soonest first, from `from` on. Joining neighbours keeps
 * where one booking ends and the next begins, or what the host closed herself, private.
 */
export function mergeTaken(ranges: readonly DateRange[], from: string): DateRange[] {
  const merged: DateRange[] = [];
  const sorted = ranges
    .filter((r) => r.checkOut > from && r.checkOut > r.checkIn)
    .map((r) => ({ checkIn: r.checkIn < from ? from : r.checkIn, checkOut: r.checkOut }))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && range.checkIn <= last.checkOut) {
      if (range.checkOut > last.checkOut) last.checkOut = range.checkOut;
    } else {
      merged.push(range);
    }
  }
  return merged;
}

/**
 * When the room is free, soonest first, looking at bookings that begin before `until`. `taken`
 * comes from mergeTaken. The last period has no end: nothing is booked after it by then.
 */
export function freePeriods(
  start: string,
  taken: readonly DateRange[],
  until: string,
): { from: string; to: string | null }[] {
  const periods: { from: string; to: string | null }[] = [];
  let from = start;
  for (const range of taken) {
    if (range.checkOut <= from || range.checkIn >= until) continue;
    if (range.checkIn > from) periods.push({ from, to: range.checkIn });
    from = range.checkOut;
  }
  return [...periods, { from, to: null }];
}

/** Whether she can sleep there that night. */
export function isNightFree(day: string, start: string, taken: readonly DateRange[]): boolean {
  return (
    day >= start && !taken.some((r) => overlaps({ checkIn: day, checkOut: addDays(day, 1) }, r))
  );
}

/** Whether a day can be her check out, once she has a check in. */
function canCheckOut(checkIn: string, day: string, taken: readonly DateRange[]): boolean {
  return day > checkIn && !taken.some((r) => overlaps({ checkIn, checkOut: day }, r));
}

/** Whether pressing a day does anything: a free night, or a check out for the chosen check in. */
export function canPick(
  dates: ChosenDates,
  day: string,
  start: string,
  taken: readonly DateRange[],
): boolean {
  if (dates.checkIn && !dates.checkOut && canCheckOut(dates.checkIn, day, taken)) return true;
  return isNightFree(day, start, taken);
}

/** The first press is check in, the next check out. An earlier day, or one past taken nights, starts over. */
export function pickDay(
  dates: ChosenDates,
  day: string,
  start: string,
  taken: readonly DateRange[],
): ChosenDates {
  if (!canPick(dates, day, start, taken)) return dates;
  if (dates.checkIn && !dates.checkOut && canCheckOut(dates.checkIn, day, taken)) {
    return { checkIn: dates.checkIn, checkOut: day };
  }
  return { checkIn: day, checkOut: '' };
}

/** Why she cannot ask for these dates yet, or null when she can. */
export function datesProblem(
  dates: ChosenDates,
  start: string,
  taken: readonly DateRange[],
): 'missing' | 'order' | 'tooEarly' | 'taken' | null {
  if (!dates.checkIn || !dates.checkOut) return 'missing';
  if (dates.checkOut <= dates.checkIn) return 'order';
  if (dates.checkIn < start) return 'tooEarly';
  return taken.some((r) => overlaps(dates, r)) ? 'taken' : null;
}
