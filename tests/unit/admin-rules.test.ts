import { describe, expect, it } from 'vitest';
import {
  byPriority,
  checkTriggerWord,
  findTriggers,
  flagScore,
  formatLeft,
  maskContact,
  priorityOf,
  staffCan,
  ADMIN_ACTIONS,
  accountRoleOf,
  timeLeft,
} from '@/lib/admin-rules';

const now = new Date('2026-12-16T10:00:00Z');
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

describe('staff roles', () => {
  it('supervisors have admin accounts; moderators have moderator accounts', () => {
    expect(accountRoleOf('supervisor')).toBe('admin');
    expect(accountRoleOf('moderator')).toBe('moderator');
  });

  it('only an admin bans, reads chats, sees the audit log and does the rest of the list', () => {
    expect(ADMIN_ACTIONS).toEqual(
      expect.arrayContaining(['ban', 'longHold', 'readChat', 'auditLog', 'tier', 'rules']),
    );
    for (const action of ADMIN_ACTIONS) {
      expect(staffCan('moderator', action)).toBe(false);
      expect(staffCan('supervisor', action)).toBe(true);
    }
    expect(staffCan('moderator', 'hold')).toBe(true);
    expect(staffCan('moderator', 'review')).toBe(true);
  });
});

describe('clocks', () => {
  it('counts down from the target and colours by what is left', () => {
    expect(timeLeft(ago(30), 4, now)).toEqual({ minutes: 210, tone: 'ok' });
    expect(timeLeft(ago(132), 4, now)).toEqual({ minutes: 108, tone: 'mid' });
    expect(timeLeft(ago(200), 4, now).tone).toBe('late');
    expect(timeLeft(ago(300), 4, now).minutes).toBeLessThan(0);
  });

  it('formats as hours and minutes, or nothing once overdue', () => {
    expect(formatLeft(108)).toEqual({ h: 1, m: 48 });
    expect(formatLeft(-5)).toBeNull();
  });
});

describe('priority', () => {
  it('urgent first, then fraud, then the rest; oldest first within each', () => {
    expect(priorityOf('safety', true)).toBe('urgent');
    expect(priorityOf('fraud', false)).toBe('high');
    expect(priorityOf('spam', false)).toBe('normal');
    const rows = [
      { id: 'a', priority: 'normal' as const, createdAt: ago(500) },
      { id: 'b', priority: 'urgent' as const, createdAt: ago(10) },
      { id: 'c', priority: 'urgent' as const, createdAt: ago(60) },
      { id: 'd', priority: 'high' as const, createdAt: ago(5) },
    ];
    expect([...rows].sort(byPriority).map((r) => r.id)).toEqual(['c', 'b', 'd', 'a']);
  });
});

describe('the safety scan', () => {
  it('scores the most serious flag', () => {
    expect(flagScore([])).toBe(0);
    expect(flagScore(['offPlatform', 'threat'])).toBe(0.93);
    expect(flagScore(['trigger'])).toBeGreaterThan(0.7);
  });

  it('finds trigger words, unless a never-flag phrase is in the message', () => {
    const words = ['whatsapp', 'room number'];
    expect(findTriggers('Text me on WhatsApp', words, [])).toEqual(['whatsapp']);
    expect(
      findTriggers('A room for my mother, room number 4', words, ['room for my mother']),
    ).toEqual([]);
  });

  it('checks a new word: not empty, not too long, not twice', () => {
    expect(checkTriggerWord(' ', [])).toBe('empty');
    expect(checkTriggerWord('x'.repeat(41), [])).toBe('tooLong');
    expect(checkTriggerWord('WhatsApp', ['whatsapp'])).toBe('duplicate');
    expect(checkTriggerWord('telegram', ['whatsapp'])).toBe('ok');
  });
});

describe('contact details', () => {
  it('are masked on the desk', () => {
    expect(maskContact('layla@gmail.com')).toBe('l•••@gmail.com');
    expect(maskContact('+90 555 123 12 34')).toBe('+90 5•• ••• 12 34');
  });
});
