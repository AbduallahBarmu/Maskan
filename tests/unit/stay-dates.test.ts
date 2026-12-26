import { describe, expect, it } from 'vitest';
import {
  canPick,
  datesProblem,
  freePeriods,
  isNightFree,
  mergeTaken,
  pickDay,
} from '@/lib/stay-dates';

const start = '2027-01-05';
const taken = [{ checkIn: '2027-01-20', checkOut: '2027-01-25' }];
const none = { checkIn: '', checkOut: '' };

describe('taken nights', () => {
  it('joins bookings and closed days, so nobody can tell them apart', () => {
    expect(
      mergeTaken(
        [
          { checkIn: '2027-01-12', checkOut: '2027-01-13' },
          { checkIn: '2027-01-08', checkOut: '2027-01-12' },
          { checkIn: '2027-02-01', checkOut: '2027-02-03' },
          { checkIn: '2026-12-01', checkOut: '2026-12-20' },
          { checkIn: '2026-12-30', checkOut: '2027-01-02' },
        ],
        '2027-01-01',
      ),
    ).toEqual([
      { checkIn: '2027-01-01', checkOut: '2027-01-02' },
      { checkIn: '2027-01-08', checkOut: '2027-01-13' },
      { checkIn: '2027-02-01', checkOut: '2027-02-03' },
    ]);
  });

  it('says when the room is free, around the bookings', () => {
    expect(freePeriods(start, taken, '2028-01-01')).toEqual([
      { from: '2027-01-05', to: '2027-01-20' },
      { from: '2027-01-25', to: null },
    ]);
    expect(freePeriods('2027-01-22', taken, '2028-01-01')).toEqual([
      { from: '2027-01-25', to: null },
    ]);
    expect(freePeriods('2027-02-01', taken, '2028-01-01')).toEqual([
      { from: '2027-02-01', to: null },
    ]);
    expect(freePeriods(start, [], '2028-01-01')).toEqual([{ from: start, to: null }]);
  });

  it('leaves out bookings past the months the calendar shows', () => {
    expect(freePeriods(start, taken, '2027-01-20')).toEqual([{ from: start, to: null }]);
  });

  it('leaves the day a guest leaves free for the next one', () => {
    expect(isNightFree('2027-01-19', start, taken)).toBe(true);
    expect(isNightFree('2027-01-20', start, taken)).toBe(false);
    expect(isNightFree('2027-01-24', start, taken)).toBe(false);
    expect(isNightFree('2027-01-25', start, taken)).toBe(true);
    expect(isNightFree('2027-01-04', start, taken)).toBe(false);
  });
});

describe('picking dates', () => {
  const from = pickDay(none, '2027-01-10', start, taken);

  it('takes check in, then check out', () => {
    expect(from).toEqual({ checkIn: '2027-01-10', checkOut: '' });
    expect(pickDay(from, '2027-01-14', start, taken)).toEqual({
      checkIn: '2027-01-10',
      checkOut: '2027-01-14',
    });
  });

  it('lets her leave on the day the next guest comes, never later', () => {
    expect(canPick(from, '2027-01-20', start, taken)).toBe(true);
    expect(pickDay(from, '2027-01-20', start, taken).checkOut).toBe('2027-01-20');
    expect(pickDay(from, '2027-01-21', start, taken)).toEqual(from);
    // Past the taken nights: a new check in.
    expect(pickDay(from, '2027-01-28', start, taken)).toEqual({
      checkIn: '2027-01-28',
      checkOut: '',
    });
  });

  it('starts over on an earlier day, or once both are chosen', () => {
    expect(pickDay(from, '2027-01-07', start, taken).checkIn).toBe('2027-01-07');
    const both = { checkIn: '2027-01-10', checkOut: '2027-01-14' };
    expect(pickDay(both, '2027-01-12', start, taken)).toEqual({
      checkIn: '2027-01-12',
      checkOut: '',
    });
  });

  it('says what is wrong with typed dates', () => {
    const problem = (checkIn: string, checkOut: string) =>
      datesProblem({ checkIn, checkOut }, start, taken);
    expect(problem('2027-01-10', '')).toBe('missing');
    expect(problem('2027-01-10', '2027-01-10')).toBe('order');
    expect(problem('2027-01-04', '2027-01-10')).toBe('tooEarly');
    expect(problem('2027-01-18', '2027-01-27')).toBe('taken');
    expect(problem('2027-01-10', '2027-01-20')).toBeNull();
  });
});
