import type { Role } from './account-rules';
import type { ReportCategory } from '@/types/report';
import type { ScanFlag } from '@/types/message';
import type { StaffRole } from '@/types/admin';

/** Hours to answer: urgent reports 4, other reports and ID checks 24, new listings 48. */
export const URGENT_HOURS = 4;
export const REPORT_HOURS = 24;
export const ID_CHECK_HOURS = 24;
export const LISTING_HOURS = 48;
/** Appeals are answered within this many days. */
export const APPEAL_DAYS = 7;
/** A ban is typed out in full before it happens. */
export const BAN_CONFIRM_WORD = 'BAN';

const HOUR = 3_600_000;

/** The account role that goes with a place on the staff list: supervisors are admins. */
export function accountRoleOf(role: StaffRole): Extract<Role, 'admin' | 'moderator'> {
  return role === 'supervisor' ? 'admin' : 'moderator';
}

/**
 * What each staff role may do. Moderators work the daily queues; admins (role `supervisor`)
 * also do what is permanent, private or about the whole platform. The services check this
 * list before they change or show anything, whatever the screen offers.
 */
const MODERATOR_ACTIONS = ['review', 'hold'] as const;
export const ADMIN_ACTIONS = [
  'longHold',
  'liftAdminHold',
  'undoAdminTakedown',
  'ban',
  'reverseBan',
  'answerRequests',
  'readChat',
  'auditLog',
  'search',
  'platformNumbers',
  'tier',
  'rules',
  'deleteAccount',
  'staff',
  'stepIn',
] as const;
export type StaffAction = (typeof MODERATOR_ACTIONS)[number] | (typeof ADMIN_ACTIONS)[number];

export function staffCan(role: StaffRole, action: StaffAction): boolean {
  return role === 'supervisor' || (MODERATOR_ACTIONS as readonly string[]).includes(action);
}

/** An ID photo or a chat a staff member chose to open closes again after this long. */
export const LOOK_MINUTES = 30;

export interface TimeLeft {
  /** Minutes left; negative once overdue. */
  minutes: number;
  /** ok: more than half left; mid: less than half; late: under a quarter or overdue. */
  tone: 'ok' | 'mid' | 'late';
}

/** Time left of an answer window that started at `from`. */
export function timeLeft(from: string, hours: number, now: Date): TimeLeft {
  const minutes = Math.floor((Date.parse(from) + hours * HOUR - now.getTime()) / 60_000);
  const share = minutes / (hours * 60);
  return { minutes, tone: share > 0.5 ? 'ok' : share > 0.25 ? 'mid' : 'late' };
}

/** "1 h 48 min", "17 h", "Overdue". */
export function formatLeft(minutes: number): { h: number; m: number } | null {
  if (minutes <= 0) return null;
  return { h: Math.floor(minutes / 60), m: minutes % 60 };
}

export type Priority = 'urgent' | 'high' | 'normal';

/** Urgent categories first, then fraud, then everything else. */
export function priorityOf(category: ReportCategory, urgent: boolean): Priority {
  if (urgent) return 'urgent';
  return category === 'fraud' ? 'high' : 'normal';
}

const PRIORITY_ORDER: Record<Priority, number> = { urgent: 0, high: 1, normal: 2 };

/** Urgent first, then oldest. */
export function byPriority<T extends { priority: Priority; createdAt: string }>(a: T, b: T) {
  return (
    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
    a.createdAt.localeCompare(b.createdAt)
  );
}

/**
 * The safety check's score for a message, 0 to 1. Mock: a fixed score per kind of
 * flag. TODO(Phase 7): the score comes from the safety model.
 */
export function flagScore(flags: readonly (ScanFlag | 'trigger')[]): number {
  const scores: Record<ScanFlag | 'trigger', number> = {
    threat: 0.93,
    payment: 0.84,
    trigger: 0.78,
    offPlatform: 0.72,
  };
  return Math.max(0, ...flags.map((f) => scores[f]));
}

/** Trigger words and phrases in a text, ignoring case; phrases on the never list win. */
export function findTriggers(text: string, words: readonly string[], never: readonly string[]) {
  const lower = text.toLowerCase();
  if (never.some((phrase) => lower.includes(phrase.toLowerCase()))) return [];
  return words.filter((word) => lower.includes(word.toLowerCase()));
}

/** "layla@maskan.com" → "l•••@maskan.com"; "+90 555 123 4567" → "+90 5•• ••• 45 67". */
export function maskContact(contact: string): string {
  if (contact.includes('@')) {
    const [name, domain] = contact.split('@');
    return `${name.charAt(0)}•••@${domain}`;
  }
  const digits = contact.replace(/\D/g, '');
  if (digits.length < 6) return '•••';
  return `+${digits.slice(0, 2)} ${digits.charAt(2)}•• ••• ${digits.slice(-4, -2)} ${digits.slice(-2)}`;
}

/** A new word: trimmed, 2 to 40 characters, not already on the list. */
export function checkTriggerWord(
  word: string,
  list: readonly string[],
): 'ok' | 'empty' | 'tooLong' | 'duplicate' {
  const value = word.trim();
  if (value.length < 2) return 'empty';
  if (value.length > 40) return 'tooLong';
  if (list.some((w) => w.toLowerCase() === value.toLowerCase())) return 'duplicate';
  return 'ok';
}

export function greetingFor(
  now: Date,
  timeZone = 'Europe/Istanbul',
): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now),
  );
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}
