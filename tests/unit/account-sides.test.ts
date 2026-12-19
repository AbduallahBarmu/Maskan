import { describe, expect, it } from 'vitest';
import { accountSides, leadSide } from '@/lib/account-rules';

describe('account sides', () => {
  it('offers only the sides she has', () => {
    expect(accountSides(['traveler'], false)).toEqual(['traveler']);
    expect(accountSides(['host'], false)).toEqual(['host']);
    expect(accountSides(['host', 'traveler'], false)).toEqual(['traveler', 'host']);
    expect(accountSides(['traveler', 'organizer'], false)).toEqual(['traveler', 'organizer']);
  });

  it('adds organizing when she runs an event, with or without the role', () => {
    expect(accountSides(['traveler'], true)).toEqual(['traveler', 'organizer']);
  });

  it('never offers a side to staff', () => {
    expect(accountSides(['admin'], false)).toEqual([]);
  });

  it('leads with her saved side only while she still has it', () => {
    expect(leadSide('organizer', ['traveler', 'organizer'])).toBe('organizer');
    expect(leadSide('host', ['traveler'])).toBe('traveler');
    expect(leadSide(undefined, ['host'])).toBe('host');
    expect(leadSide(undefined, [])).toBe('traveler');
  });
});
