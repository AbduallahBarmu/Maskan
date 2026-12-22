import { describe, expect, it } from 'vitest';
import {
  dutyOf,
  istanbulDay,
  planShifts,
  shiftsOverlap,
  shiftTimes,
  type ShiftInput,
} from '@/lib/shift-rules';

// 22 December 2026, 15:00 in Istanbul.
const now = new Date('2026-12-22T12:00:00Z');
const input = (over: Partial<ShiftInput> = {}): ShiftInput => ({
  day: '2026-12-23',
  from: '14:00',
  to: '22:00',
  repeat: 'once',
  ...over,
});

describe('shifts', () => {
  it('are in Istanbul time, and one that ends before it starts ends the next day', () => {
    expect(shiftTimes('2026-12-22', '22:00', '06:00')).toEqual({
      start: '2026-12-22T19:00:00.000Z',
      end: '2026-12-23T03:00:00.000Z',
    });
    expect(istanbulDay(new Date('2026-12-22T21:30:00Z'))).toBe('2026-12-23');
  });

  it('are refused when wrong, over 12 hours, or over already', () => {
    expect(planShifts(input({ day: 'soon' }), now)).toEqual({ ok: false, reason: 'invalid' });
    expect(planShifts(input({ from: '' }), now)).toEqual({ ok: false, reason: 'invalid' });
    expect(planShifts(input({ to: '14:00' }), now)).toEqual({ ok: false, reason: 'invalid' });
    expect(planShifts(input({ from: '08:00', to: '20:30' }), now)).toEqual({
      ok: false,
      reason: 'tooLong',
    });
    expect(planShifts(input({ day: '2026-12-22', from: '07:00', to: '15:00' }), now)).toEqual({
      ok: false,
      reason: 'past',
    });
  });

  it('repeat every day for a week, or weekly for four weeks', () => {
    const starts = (repeat: ShiftInput['repeat']) => {
      const plan = planShifts(input({ repeat }), now);
      return plan.ok ? plan.times.map((x) => x.start.slice(0, 10)) : [];
    };
    expect(starts('once')).toEqual(['2026-12-23']);
    expect(starts('week')).toHaveLength(7);
    expect(starts('week').at(-1)).toBe('2026-12-29');
    expect(starts('month')).toEqual(['2026-12-23', '2026-12-30', '2027-01-06', '2027-01-13']);
  });

  it('may meet but not overlap', () => {
    const day = shiftTimes('2026-12-22', '09:00', '17:00');
    const evening = shiftTimes('2026-12-22', '17:00', '22:00');
    expect(shiftsOverlap([evening, day])).toBe(false);
    expect(shiftsOverlap([evening, day, shiftTimes('2026-12-22', '21:00', '23:00')])).toBe(true);
  });

  it('say who is on duty, until when, or when she is next', () => {
    const day = shiftTimes('2026-12-22', '09:00', '17:00');
    const evening = shiftTimes('2026-12-22', '17:00', '22:00');
    expect(dutyOf([day], now)).toEqual({ until: day.end });
    expect(dutyOf([evening, day], now)).toEqual({ until: evening.end });
    expect(dutyOf([evening], now)).toEqual({ next: evening.start });
    expect(dutyOf([], now)).toEqual({});
    expect(dutyOf([day], new Date(day.end))).toEqual({});
  });
});
