/** The job queues (pg-boss, in the `pgboss` schema of the app's own database). */
export const QUEUES = {
  /** One per waiting request, at the end of its 24-hour clock. */
  requestClock: 'request-clock',
  /** One per confirmed stay, at 10:00 the day before arrival by the home's clock. */
  arrivalReminder: 'arrival-reminder',
  /** Every few minutes: catches up anything a job above missed. */
  sweep: 'stay-jobs-sweep',
  /** Every 15 minutes: holds that have ended, ID pictures past their 30 days, event reminders. */
  upkeep: 'upkeep',
} as const;

/** How often the sweep runs (cron, UTC). */
export const SWEEP_CRON = '*/5 * * * *';
export const UPKEEP_CRON = '*/15 * * * *';

export interface StayJobData {
  stayId: string;
}
