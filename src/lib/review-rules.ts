import type { Review } from '@/types/review';
import { scanMessage } from './message-rules';

/** Both sides have this long after the end to write a review. */
export const REVIEW_WINDOW_DAYS = 14;
/** The writer may edit or delete her review this long after sending it. */
export const REVIEW_EDIT_HOURS = 48;
export const REVIEW_MAX_LENGTH = 1000;
export const REPLY_MAX_LENGTH = 500;

const DAY = 24 * 60 * 60 * 1000;

/** The day after the end, at midnight UTC: when the review window opens. */
function windowOpens(endDate: string): number {
  return Date.parse(`${endDate}T00:00:00Z`) + DAY;
}

export type WindowState = 'tooEarly' | 'open' | 'closed';

/** Can she review something that ended (or ends) on `endDate`? */
export function reviewWindow(endDate: string, now: Date): WindowState {
  const opens = windowOpens(endDate);
  if (now.getTime() < opens) return 'tooEarly';
  return now.getTime() < opens + REVIEW_WINDOW_DAYS * DAY ? 'open' : 'closed';
}

/** Whole days left to write, counting today. */
export function daysLeft(endDate: string, now: Date): number {
  const closes = windowOpens(endDate) + REVIEW_WINDOW_DAYS * DAY;
  return Math.max(0, Math.ceil((closes - now.getTime()) / DAY));
}

/**
 * Hidden until both have written, or the window closes, so neither answers the other
 * (design proposal: publish together). With no one to answer, it shows at once.
 */
export function isPublished(
  review: Review,
  answer: Review | undefined,
  endDate: string,
  twoWay: boolean,
  now: Date,
): boolean {
  if (review.deleted || review.removed) return false;
  if (!twoWay || answer) return true;
  return reviewWindow(endDate, now) === 'closed';
}

/** Hours left to edit or delete, 0 once it is locked. One staff removed stays as it was. */
export function editHoursLeft(review: Review, now: Date): number {
  if (review.removed) return 0;
  const locks = Date.parse(review.createdAt) + REVIEW_EDIT_HOURS * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((locks - now.getTime()) / (60 * 60 * 1000)));
}

export interface ReviewInput {
  rating: number | null;
  again?: boolean | null;
  text: string;
}

export type ReviewErrors = Partial<
  Record<'rating' | 'again' | 'text', 'required' | 'tooLong' | 'private'>
>;

/** Checks a review before it is saved. `askAgain`: a stay asks "would you stay again". */
export function validateReview(input: ReviewInput, askAgain: boolean): ReviewErrors {
  const errors: ReviewErrors = {};
  if (!input.rating || input.rating < 1 || input.rating > 5) errors.rating = 'required';
  if (askAgain && (input.again === null || input.again === undefined)) errors.again = 'required';
  const text = input.text.trim();
  if (!text) errors.text = 'required';
  else if (text.length > REVIEW_MAX_LENGTH) errors.text = 'tooLong';
  else if (containsPrivateDetails(text)) errors.text = 'private';
  return errors;
}

/** Phone numbers, emails and links do not belong in a public review. */
export function containsPrivateDetails(text: string): boolean {
  return scanMessage(text).includes('offPlatform');
}
