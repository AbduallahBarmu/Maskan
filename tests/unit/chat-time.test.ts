import { describe, expect, it } from 'vitest';
import { chatTime, dayLabel, listTime } from '@/features/messages/time';

// 14:00 in Istanbul (UTC+3) on Wednesday 18 November 2026.
const now = new Date('2026-11-18T11:00:00Z');

describe('listTime', () => {
  it('counts minutes, then hours, the same day', () => {
    expect(listTime('2026-11-18T10:59:40Z', now)).toEqual({ kind: 'now' });
    expect(listTime('2026-11-18T10:58:00Z', now)).toEqual({ kind: 'minutes', count: 2 });
    expect(listTime('2026-11-18T10:00:00Z', now)).toEqual({ kind: 'hours', count: 1 });
    // 00:30 in Istanbul is still today.
    expect(listTime('2026-11-17T21:30:00Z', now)).toEqual({ kind: 'hours', count: 13 });
  });

  it('says yesterday, then the weekday, then the date', () => {
    // 23:30 on 17 November in Istanbul.
    expect(listTime('2026-11-17T20:30:00Z', now)).toEqual({ kind: 'yesterday' });
    expect(listTime('2026-11-16T09:00:00Z', now)).toEqual({ kind: 'text', text: 'Mon' });
    expect(listTime('2026-11-04T09:00:00Z', now)).toEqual({ kind: 'text', text: 'Nov 4' });
  });
});

describe('dayLabel', () => {
  it('names today and yesterday, and dates before', () => {
    expect(dayLabel('2026-11-18T06:00:00Z', now)).toEqual({ kind: 'today' });
    expect(dayLabel('2026-11-17T06:00:00Z', now)).toEqual({ kind: 'yesterday' });
    expect(dayLabel('2026-01-12T06:00:00Z', now)).toEqual({ kind: 'text', text: 'Mon 12 Jan' });
  });
});

describe('chatTime', () => {
  it('shows the clock today and the date before', () => {
    expect(chatTime('2026-11-18T07:04:00Z', now)).toBe('10:04');
    expect(chatTime('2026-11-12T07:04:00Z', now)).toBe('12 Nov, 10:04');
  });
});
