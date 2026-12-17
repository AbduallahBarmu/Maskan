import { describe, expect, it } from 'vitest';
import { formatAverage, ratingOf, replySpeed, responseRate } from '@/lib/member-stats';

describe('member stats', () => {
  it('averages ratings to one decimal, or none without reviews', () => {
    expect(ratingOf([])).toEqual({ count: 0, average: null });
    expect(ratingOf([5, 4, 4])).toEqual({ count: 3, average: 4.3 });
    expect(formatAverage(5)).toBe('5.0');
  });

  it('counts answered requests against expired ones only', () => {
    const r = (status: Parameters<typeof responseRate>[0][number]['status'], instant = false) => ({
      status,
      instant,
    });
    expect(responseRate([])).toBeNull();
    expect(responseRate([r('requested'), r('withdrawn'), r('confirmed', true)])).toBeNull();
    expect(responseRate([r('confirmed'), r('declined'), r('question'), r('expired')])).toBe(75);
    expect(responseRate([r('completed'), r('cancelledByGuest')])).toBe(100);
  });

  it('reads reply speed from the median reply', () => {
    expect(replySpeed([])).toBeNull();
    expect(replySpeed([10, 20, 3000])).toBe('hour');
    expect(replySpeed([30, 200])).toBe('fewHours');
    expect(replySpeed([600, 1200])).toBe('day');
    expect(replySpeed([2000, 3000, 10])).toBe('days');
  });
});
