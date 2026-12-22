import 'server-only';
import {
  checkTriggerWord,
  FLAGGED_HOURS,
  flagScore,
  LOOK_MINUTES,
  timeLeft,
  type TimeLeft,
} from '@/lib/admin-rules';
import type { ModerationRules, StaffMember } from '@/types/admin';
import type { Message, Thread } from '@/types/message';
import { adminStore } from '../../store/admin';
import { messageStore } from '../../store/messages';
import { reportStore } from '../../store/reports';
import { audit, memberName, memberNames, openFlaggedMessages, may } from './core';

/**
 * Flagged messages and the moderation rules (Stage 1.8); trips and events are in posts.ts.
 * Admins read a chat only when it was flagged or reported, and each read is logged.
 */

export interface FlaggedMessage {
  id: string;
  threadId: string;
  /** The two women: "Layla and Selin". */
  chat: string;
  /** The matched words, or the scan's flags. */
  why: string[];
  score: number;
  at: string;
  /** Until its 24 hours are over. */
  left: TimeLeft;
}

async function chatName(thread: Thread): Promise<string> {
  const nameOf = await memberNames(thread.memberIds);
  return thread.memberIds.map(nameOf).join(' and ');
}

/** Messages waiting for a look, riskiest first. For admins only: a moderator reads no chats. */
export async function getFlagged(
  by: Pick<StaffMember, 'role'>,
  now: Date,
): Promise<FlaggedMessage[]> {
  if (!(await may(by, 'readChat'))) return [];
  const rules = await adminStore().rules();
  const items: FlaggedMessage[] = [];
  for (const { thread, message } of await openFlaggedMessages()) {
    items.push({
      id: message.id,
      threadId: thread.id,
      chat: await chatName(thread),
      why: matchedWords(message, rules),
      score: flagScore(message.flags ?? []),
      at: message.sentAt,
      left: timeLeft(message.sentAt, FLAGGED_HOURS, now),
    });
  }
  // Then by id: the table's pages never repeat or skip a row.
  return items.sort(
    (a, b) => b.score - a.score || b.at.localeCompare(a.at) || a.id.localeCompare(b.id),
  );
}

/** The trigger words a message matched, or its scan flags. */
function matchedWords(message: Message, rules: ModerationRules): string[] {
  const lower = message.body.toLowerCase();
  const words = rules.triggerWords.filter((w) => lower.includes(w));
  return words.length > 0 ? words : (message.flags ?? []).filter((f) => f !== 'trigger');
}

export interface ChatView {
  thread: Thread;
  names: Record<string, string>;
  flaggedIds: string[];
}

/** Whether a dispute is open about the stay this chat belongs to. */
async function disputedStay(thread: Thread): Promise<boolean> {
  if (!thread.stayId) return false;
  return (await adminStore().disputes()).some((d) => d.stayId === thread.stayId);
}

/**
 * May the desk read this chat at all: flagged, reported, or a disputed stay's. Each read
 * is logged by `readChat` before the page shows it.
 */
export async function chatReadable(threadId: string): Promise<boolean> {
  const thread = await messageStore().get(threadId);
  if (!thread) return false;
  const reports = await reportStore().all();
  return (
    reports.some((r) => r.target.kind === 'message' && r.target.threadId === threadId) ||
    (await disputedStay(thread)) ||
    thread.messages.some((m) => (m.flags?.length ?? 0) > 0)
  );
}

/** Opens the chat to this staff member for 30 minutes, after `readChat` logged it. */
export function openChatFor(staffId: string, threadId: string, now: Date): Promise<void> {
  return adminStore().openChat(staffId, threadId, new Date(now.getTime() + LOOK_MINUTES * 60_000));
}

/** Did this staff member choose to read the chat in the last 30 minutes (logged)? */
export async function chatOpenFor(staffId: string, threadId: string, now: Date): Promise<boolean> {
  const until = await adminStore().chatReadUntil(staffId, threadId);
  return !!until && until.getTime() > now.getTime();
}

async function namesIn(ids: string[]): Promise<Record<string, string>> {
  const nameOf = await memberNames(ids);
  return Object.fromEntries(ids.map((id) => [id, nameOf(id)]));
}

/** The chat as the desk sees it, after the read was logged. */
export async function chatView(threadId: string): Promise<ChatView | null> {
  const thread = await messageStore().get(threadId);
  if (!thread || !(await chatReadable(threadId))) return null;
  const cleared = await adminStore().clearedFlags();
  return {
    thread,
    names: await namesIn(thread.memberIds),
    flaggedIds: thread.messages
      .filter((m) => (m.flags?.length ?? 0) > 0 && !cleared.has(m.id) && !m.removedAt)
      .map((m) => m.id),
  };
}

/** Admins only. Reading a chat is logged; the member it belongs to can ask who read it. */
export async function readChat(
  by: StaffMember,
  threadId: string,
  now: Date,
): Promise<ChatView | null> {
  if (!(await may(by, 'readChat'))) return null;
  const thread = await messageStore().get(threadId);
  if (!thread) return null;
  const reports = await reportStore().all();
  const reported = reports.some(
    (r) => r.target.kind === 'message' && r.target.threadId === threadId,
  );
  const disputed = await disputedStay(thread);
  const flagged = thread.messages.filter((m) => (m.flags?.length ?? 0) > 0);
  if (!reported && !disputed && flagged.length === 0) return null;
  await audit(
    by.id,
    'openedChat',
    await chatName(thread),
    reported ? 'Reported' : disputed ? 'Dispute' : 'Flagged',
    now,
    { kind: 'chat', id: threadId },
  );
  const cleared = await adminStore().clearedFlags();
  return {
    thread,
    names: await namesIn(thread.memberIds),
    flaggedIds: flagged.filter((m) => !cleared.has(m.id) && !m.removedAt).map((m) => m.id),
  };
}

export async function findMessage(threadId: string, messageId: string) {
  const thread = await messageStore().get(threadId);
  return { thread, message: thread?.messages.find((m) => m.id === messageId) };
}

export type ContentResult =
  { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' | 'invalid' | 'changed' };

export async function removeMessage(
  by: StaffMember,
  threadId: string,
  messageId: string,
  now: Date,
): Promise<ContentResult> {
  if (!((await may(by, 'reports')) || (await may(by, 'readChat'))))
    return { ok: false, reason: 'notAllowed' };
  const { thread, message } = await findMessage(threadId, messageId);
  if (!thread || !message) return { ok: false, reason: 'notFound' };
  if (!message.removedAt) {
    await messageStore().updateMessage(threadId, messageId, { removedAt: now.toISOString() });
  }
  await audit(
    by.id,
    'removedMessage',
    await memberName(message.senderId),
    await chatName(thread),
    now,
    { kind: 'member', id: message.senderId },
  );
  return { ok: true };
}

/**
 * "Not a problem" clears the flag. "Never flag this phrase again" also puts the matched
 * words on the never-flag list, which changes the rules: admins only.
 */
export async function clearFlag(
  by: StaffMember,
  threadId: string,
  messageId: string,
  never: boolean,
  now: Date,
): Promise<ContentResult> {
  if (!(await may(by, 'readChat'))) return { ok: false, reason: 'notAllowed' };
  const { thread, message } = await findMessage(threadId, messageId);
  if (!thread || !message) return { ok: false, reason: 'notFound' };
  if (never && !(await may(by, 'rules'))) return { ok: false, reason: 'notAllowed' };
  await adminStore().clearFlag(message.id, by.id);
  await audit(by.id, 'clearedFlag', await chatName(thread), undefined, now, {
    kind: 'chat',
    id: threadId,
  });
  if (never) {
    const rules = await adminStore().rules();
    const added: string[] = [];
    for (const word of matchedWords(message, rules)) {
      if (!rules.triggerWords.includes(word)) continue;
      if (rules.neverFlag.some((n) => n.phrase === word)) continue;
      rules.neverFlag.push({ phrase: word, by: by.id, at: now.toISOString() });
      added.push(word);
    }
    if (added.length > 0) await adminStore().saveRules(rules);
    for (const word of added) await audit(by.id, 'neverFlag', word, undefined, now);
  }
  return { ok: true };
}

export function getRules(): Promise<ModerationRules> {
  return adminStore().rules();
}

export type RulesResult =
  | { ok: true }
  | { ok: false; reason: 'notAllowed' | 'empty' | 'tooLong' | 'duplicate' | 'notFound' };

/** Admins only. Changes apply to new messages. */
export async function addTriggerWord(
  by: StaffMember,
  word: string,
  now: Date,
): Promise<RulesResult> {
  if (!(await may(by, 'rules'))) return { ok: false, reason: 'notAllowed' };
  const rules = await adminStore().rules();
  const check = checkTriggerWord(word, rules.triggerWords);
  if (check !== 'ok') return { ok: false, reason: check };
  rules.triggerWords.push(word.trim().toLowerCase());
  await adminStore().saveRules(rules);
  await audit(by.id, 'rules', 'Trigger words', `Added "${word.trim()}"`, now);
  return { ok: true };
}

export async function removeTriggerWord(
  by: StaffMember,
  word: string,
  now: Date,
): Promise<RulesResult> {
  if (!(await may(by, 'rules'))) return { ok: false, reason: 'notAllowed' };
  const rules = await adminStore().rules();
  if (!rules.triggerWords.includes(word)) return { ok: false, reason: 'notFound' };
  rules.triggerWords = rules.triggerWords.filter((w) => w !== word);
  await adminStore().saveRules(rules);
  await audit(by.id, 'rules', 'Trigger words', `Removed "${word}"`, now);
  return { ok: true };
}

export async function removeNeverFlag(
  by: StaffMember,
  phrase: string,
  now: Date,
): Promise<RulesResult> {
  if (!(await may(by, 'rules'))) return { ok: false, reason: 'notAllowed' };
  const rules = await adminStore().rules();
  const before = rules.neverFlag.length;
  rules.neverFlag = rules.neverFlag.filter((n) => n.phrase !== phrase);
  if (rules.neverFlag.length === before) return { ok: false, reason: 'notFound' };
  await adminStore().saveRules(rules);
  await audit(by.id, 'rules', 'Never flag', `Removed "${phrase}"`, now);
  return { ok: true };
}

export async function addNeverFlag(
  by: StaffMember,
  phrase: string,
  now: Date,
): Promise<RulesResult> {
  if (!(await may(by, 'rules'))) return { ok: false, reason: 'notAllowed' };
  const rules = await adminStore().rules();
  const check = checkTriggerWord(
    phrase,
    rules.neverFlag.map((n) => n.phrase),
  );
  if (check !== 'ok') return { ok: false, reason: check };
  rules.neverFlag.push({ phrase: phrase.trim().toLowerCase(), by: by.id, at: now.toISOString() });
  await adminStore().saveRules(rules);
  await audit(by.id, 'rules', 'Never flag', `Added "${phrase.trim()}"`, now);
  return { ok: true };
}

export async function setThresholds(
  by: StaffMember,
  reviewAbove: ModerationRules['reviewAbove'],
  pauseAbove: ModerationRules['pauseAbove'],
  now: Date,
): Promise<RulesResult> {
  if (!(await may(by, 'rules'))) return { ok: false, reason: 'notAllowed' };
  const rules = await adminStore().rules();
  await adminStore().saveRules({ ...rules, reviewAbove, pauseAbove });
  await audit(
    by.id,
    'rules',
    'Safety check',
    `Review above ${reviewAbove}, pause ${pauseAbove ?? 'never'}`,
    now,
  );
  return { ok: true };
}
