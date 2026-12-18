import type { Message, ReportCategory, ScanFlag, Thread } from '@/types/message';

export const MESSAGE_MAX_LENGTH = 2000;

/** The sender of a notice from Maskan itself (a reminder, an expired request). */
export const MASKAN_SENDER = 'maskan';
/** Screenshots on one report. */
export const REPORT_MAX_PICTURES = 4;

export const REPORT_DETAILS_MAX_LENGTH = 1000;
/** Urgent reports get an answer within this many hours and a temporary hold. */
export const URGENT_REPORT_HOURS = 4;

export type MessageError = 'empty' | 'tooLong';

export function validateMessage(body: string): MessageError | null {
  const text = body.trim();
  if (!text) return 'empty';
  if (text.length > MESSAGE_MAX_LENGTH) return 'tooLong';
  return null;
}

/**
 * The safety scan. It never blocks a message: it flags it so a moderator can read the
 * chat, and shows both women a reminder. Word lists are a first cut, English and Turkish.
 */
const patterns: Record<Exclude<ScanFlag, 'trigger'>, RegExp[]> = {
  payment: [
    /\b(iban|western union|moneygram|wire|deposit|kapora|pay (me )?(first|now|before|upfront|in advance)|send (me )?(the )?money|transfer (it )?(now|first|before))\b/i,
    /\b(crypto|bitcoin|usdt|gift card)\b/i,
  ],
  offPlatform: [
    /\b(whats ?app|telegram|signal|viber|instagram|snapchat|e-?mail me|call me)\b/i,
    /[\w.+-]+@[\w-]+\.[\w.]+/,
    // Seven or more digits, allowing spaces, dots and dashes: a phone number.
    /(?:\+?\d[\s.-]?){7,}/,
  ],
  threat: [/\b(i will (hurt|find|kill)|or else|you will regret|i know where you live)\b/i],
};

export function scanMessage(body: string): ScanFlag[] {
  return (Object.keys(patterns) as Array<keyof typeof patterns>).filter((flag) =>
    patterns[flag].some((pattern) => pattern.test(body)),
  );
}

/** Safety concerns and a suspected man are urgent. */
export function isUrgent(category: ReportCategory): boolean {
  return category === 'safety' || category === 'suspectedMan';
}

export function reportReference(n: number): string {
  return `RPT-${String(n).padStart(4, '0')}`;
}

/** Messages she has not read: from others, sent after she last opened the thread. */
export function unreadCount(thread: Thread, memberId: string): number {
  const readAt = thread.readAt[memberId] ?? '';
  return thread.messages.filter((m) => m.senderId !== memberId && m.sentAt > readAt).length;
}

/** "Read" once every other member opened the thread after it was sent. */
export function isRead(thread: Thread, message: Message): boolean {
  return thread.memberIds
    .filter((id) => id !== message.senderId)
    .every((id) => (thread.readAt[id] ?? '') >= message.sentAt);
}

export function lastMessage(thread: Thread): Message | undefined {
  return thread.messages.at(-1);
}

/** Newest activity first; a thread with no messages sorts last. */
export function sortThreads(threads: Thread[]): Thread[] {
  return [...threads].sort((a, b) =>
    (lastMessage(b)?.sentAt ?? '').localeCompare(lastMessage(a)?.sentAt ?? ''),
  );
}

/** A stay's chat has a fixed id, so "Message" links need no lookup: stay-1042 → thread-1042. */
export function stayThreadId(stayId: string): string {
  return `thread-${stayId.replace(/^stay-/, '')}`;
}

/** A plan's or event's group chat, by its fixed id; opened when the first woman joins. */
export function groupThreadId(kind: 'plan' | 'event', id: string): string {
  return `thread-${kind}-${id}`;
}
