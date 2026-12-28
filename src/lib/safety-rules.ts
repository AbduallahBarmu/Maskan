import { addDays } from './stay-rules';

/** The link closes the day after the trip ends. */
export function shareClosesOn(endDate: string): string {
  return addDays(endDate, 1);
}

export function isShareOpen(endDate: string, stopped: boolean, now: Date): boolean {
  if (stopped) return false;
  return now.getTime() < Date.parse(`${shareClosesOn(endDate)}T23:59:59Z`);
}
