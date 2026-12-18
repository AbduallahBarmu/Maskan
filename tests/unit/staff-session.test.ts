import { describe, expect, it } from 'vitest';
import { decide, staffSessionExpired } from '@/lib/permissions';

describe('staff sessions', () => {
  const start = new Date('2026-12-18T08:00:00Z');
  const hours = (h: number) => new Date(start.getTime() + h * 3_600_000);

  it('end after 12 hours for staff only', () => {
    expect(staffSessionExpired(['moderator'], start, hours(11.9))).toBe(false);
    expect(staffSessionExpired(['moderator'], start, hours(12))).toBe(true);
    expect(staffSessionExpired(['admin'], start, hours(13))).toBe(true);
    expect(staffSessionExpired(['traveler', 'host'], start, hours(400))).toBe(false);
  });

  it('the staff check page is for staff only', () => {
    expect(decide('/staff-check', ['moderator'])).toEqual({ kind: 'allow' });
    expect(decide('/staff-check', ['traveler'])).toEqual({ kind: 'notFound' });
    expect(decide('/staff-check', null)).toEqual({ kind: 'notFound' });
  });
});
