import type { Translator } from '@/i18n/types';
import type { StayStatus } from '@/types/stay';

/**
 * Real numbers for profiles, listings, plans and events: ratings from published reviews,
 * a host's response rate and how fast she replies. Nothing is shown until there is data.
 */

export interface Rating {
  count: number;
  /** One decimal, 1 to 5; null with no reviews. */
  average: number | null;
}

export const NO_RATING: Rating = { count: 0, average: null };

export function ratingOf(ratings: number[]): Rating {
  if (ratings.length === 0) return NO_RATING;
  const sum = ratings.reduce((total, r) => total + r, 0);
  return { count: ratings.length, average: Math.round((sum / ratings.length) * 10) / 10 };
}

/** "4.8", always one decimal. */
export function formatAverage(average: number): string {
  return average.toFixed(1);
}

/** She answered: accepted, declined or asked a question, whatever happened after. */
const ANSWERED: ReadonlySet<StayStatus> = new Set([
  'question',
  'confirmed',
  'completed',
  'declined',
  'cancelledByHost',
  'cancelledByGuest',
]);

/**
 * Of the requests that needed her answer, the percent she answered before they expired.
 * Instant bookings, requests still waiting and ones the guest withdrew do not count.
 */
export function responseRate(
  requests: Array<{ status: StayStatus; instant: boolean }>,
): number | null {
  const decided = requests.filter(
    (r) => !r.instant && (ANSWERED.has(r.status) || r.status === 'expired'),
  );
  if (decided.length === 0) return null;
  const answered = decided.filter((r) => r.status !== 'expired').length;
  return Math.round((answered / decided.length) * 100);
}

export type ReplySpeed = 'hour' | 'fewHours' | 'day' | 'days';

/** What a card or listing page shows: guests' rating of the room, and its host's replies. */
export interface ListingStats {
  rating: Rating;
  /** Percent of requests answered; null before any. */
  rate: number | null;
  speed: ReplySpeed | null;
}

/** How fast she usually replies, from the minutes each first reply took (the median). */
export function replySpeed(minutes: number[]): ReplySpeed | null {
  if (minutes.length === 0) return null;
  const sorted = [...minutes].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  if (median <= 60) return 'hour';
  if (median <= 6 * 60) return 'fewHours';
  if (median <= 24 * 60) return 'day';
  return 'days';
}

/** "4.8 · 3 reviews", or "No reviews yet". Takes the root translator. */
export function ratingText(rating: Rating, t: Translator<never>): string {
  return rating.average === null
    ? t('common.noReviews')
    : t('common.rating', { average: formatAverage(rating.average), count: rating.count });
}

/** "Response rate 90%" and "Replies within a few hours", whichever there is data for. */
export function replyTexts(
  stats: Pick<ListingStats, 'rate' | 'speed'>,
  t: Translator<never>,
): Array<{ icon: 'chat' | 'clock'; text: string }> {
  return [
    ...(stats.rate !== null
      ? [{ icon: 'chat' as const, text: t('common.responseRate', { rate: stats.rate }) }]
      : []),
    ...(stats.speed
      ? [{ icon: 'clock' as const, text: t(`common.replySpeed.${stats.speed}`) }]
      : []),
  ];
}
