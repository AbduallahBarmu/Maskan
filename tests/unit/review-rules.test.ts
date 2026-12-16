import { describe, expect, it } from 'vitest';
import {
  containsPrivateDetails,
  daysLeft,
  editHoursLeft,
  isPublished,
  reviewWindow,
  validateReview,
} from '@/lib/review-rules';
import type { Review } from '@/types/review';

const at = (iso: string) => new Date(iso);

const review = (over: Partial<Review> = {}): Review => ({
  id: 'r1',
  subject: { kind: 'stay', id: 's1' },
  authorId: 'a',
  aboutId: 'b',
  rating: 5,
  text: 'Lovely',
  createdAt: '2027-03-02T10:00:00Z',
  ...over,
});

describe('reviewWindow', () => {
  it('opens the day after the end and stays open 14 days', () => {
    expect(reviewWindow('2027-03-01', at('2027-03-01T20:00:00Z'))).toBe('tooEarly');
    expect(reviewWindow('2027-03-01', at('2027-03-02T00:00:00Z'))).toBe('open');
    expect(reviewWindow('2027-03-01', at('2027-03-15T23:59:00Z'))).toBe('open');
    expect(reviewWindow('2027-03-01', at('2027-03-16T00:00:00Z'))).toBe('closed');
  });

  it('counts whole days left', () => {
    expect(daysLeft('2027-03-01', at('2027-03-02T00:00:00Z'))).toBe(14);
    expect(daysLeft('2027-03-01', at('2027-03-15T12:00:00Z'))).toBe(1);
    expect(daysLeft('2027-03-01', at('2027-04-01T00:00:00Z'))).toBe(0);
  });
});

describe('isPublished', () => {
  const now = at('2027-03-05T00:00:00Z');
  it('waits for the other review, or the window to close', () => {
    expect(isPublished(review(), undefined, '2027-03-01', true, now)).toBe(false);
    expect(isPublished(review(), review({ id: 'r2' }), '2027-03-01', true, now)).toBe(true);
    expect(isPublished(review(), undefined, '2027-03-01', true, at('2027-03-20T00:00:00Z'))).toBe(
      true,
    );
  });

  it('shows a one-way review at once, and never a deleted or removed one', () => {
    expect(isPublished(review(), undefined, '2027-03-01', false, now)).toBe(true);
    expect(isPublished(review({ deleted: true }), review(), '2027-03-01', true, now)).toBe(false);
    expect(isPublished(review({ removed: true }), undefined, '2027-03-01', false, now)).toBe(false);
  });
});

describe('editHoursLeft', () => {
  it('counts down 48 hours, then locks', () => {
    expect(editHoursLeft(review(), at('2027-03-02T10:00:00Z'))).toBe(48);
    expect(editHoursLeft(review(), at('2027-03-03T23:00:00Z'))).toBe(11);
    expect(editHoursLeft(review(), at('2027-03-04T10:00:00Z'))).toBe(0);
  });
});

describe('validateReview', () => {
  it('needs a rating, would-again for stays, and words', () => {
    expect(validateReview({ rating: null, again: null, text: ' ' }, true)).toEqual({
      rating: 'required',
      again: 'required',
      text: 'required',
    });
    expect(validateReview({ rating: 4, text: 'Kind host' }, false)).toEqual({});
    expect(validateReview({ rating: 6, again: true, text: 'x' }, true)).toEqual({
      rating: 'required',
    });
  });

  it('refuses long text and private details', () => {
    expect(validateReview({ rating: 4, text: 'x'.repeat(1001) }, false).text).toBe('tooLong');
    expect(validateReview({ rating: 4, text: 'Call +90 555 123 4567' }, false).text).toBe(
      'private',
    );
    expect(containsPrivateDetails('Write to me at layla@maskan.com')).toBe(true);
    expect(containsPrivateDetails('Quiet street, lovely breakfast')).toBe(false);
  });
});
