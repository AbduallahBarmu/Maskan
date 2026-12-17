import 'server-only';
import {
  scanMessage,
  sortThreads,
  unreadCount,
  validateMessage,
  type MessageError,
} from '@/lib/message-rules';
import { currentStatus } from '@/lib/stay-rules';
import type { PublicProfile } from '@/types/member';
import type { Message, ReportCategory, ScanFlag, Thread } from '@/types/message';
import type { Stay } from '@/types/stay';
import { blocks, threads } from '../mock/messages';

export { threadIdForStay } from '../mock/messages';
import { getMember, getPublicProfile } from './members';
import { fileReport } from './reports';
import { getStay, type StayView } from './stays';
import { findTriggers, flagScore } from '@/lib/admin-rules';
import { holds, rules } from '../mock/admin';
import { listingStore } from '../store/listings';
import { memberStore } from '../store/members';
import { stayStore } from '../store/stays';

/**
 * Messages service. In Phase 2 threads and messages live in PostgreSQL and new
 * messages arrive over realtime (Ably); these functions keep the same shape.
 */

export interface ThreadSummary {
  thread: Thread;
  /** Who she is talking to: the other member of a stay chat. */
  other?: PublicProfile;
  /** Display name: the other member, or the plan or event name. */
  name: string;
  photo?: string;
  last?: Message;
  unread: number;
}

export interface ThreadView extends ThreadSummary {
  /** Everyone in the chat except her, for names on group messages. */
  members: Record<string, PublicProfile>;
  stay?: StayView;
  /** She blocked the other member. */
  blocked: boolean;
  /** The other member blocked her; she is not told why, only that she cannot send. */
  blockedBy: boolean;
  /** A message was held by the safety scan. */
  flagged: boolean;
}

function memberThreads(memberId: string): Thread[] {
  return threads.filter((t) => t.memberIds.includes(memberId));
}

function find(memberId: string, threadId: string): Thread | undefined {
  return memberThreads(memberId).find((t) => t.id === threadId);
}

function otherMember(thread: Thread, memberId: string): string | undefined {
  return thread.kind === 'stay' ? thread.memberIds.find((id) => id !== memberId) : undefined;
}

export function isBlocked(blockerId: string, blockedId: string): boolean {
  return blocks.some((b) => b.blockerId === blockerId && b.blockedId === blockedId);
}

async function summary(thread: Thread, memberId: string, now: Date): Promise<ThreadSummary> {
  const otherId = otherMember(thread, memberId);
  const other = (otherId && (await getPublicProfile(otherId, now))) || undefined;
  return {
    thread,
    other,
    name: thread.title ?? other?.firstName ?? '',
    photo: other?.photo,
    last: thread.messages.at(-1),
    unread: unreadCount(thread, memberId),
  };
}

/** Her inbox, newest first. Chats with someone she blocked are hidden. */
export async function getThreads(memberId: string, now: Date): Promise<ThreadSummary[]> {
  const visible = sortThreads(memberThreads(memberId)).filter((t) => {
    const other = otherMember(t, memberId);
    return !other || !isBlocked(memberId, other);
  });
  return Promise.all(visible.map((t) => summary(t, memberId, now)));
}

export async function getUnreadTotal(memberId: string, now: Date): Promise<number> {
  return (await getThreads(memberId, now)).reduce((n, t) => n + t.unread, 0);
}

export async function getThread(
  memberId: string,
  threadId: string,
  now: Date,
): Promise<ThreadView | null> {
  const thread = find(memberId, threadId);
  if (!thread) return null;
  const base = await summary(thread, memberId, now);
  const members: Record<string, PublicProfile> = {};
  for (const id of thread.memberIds) {
    if (id === memberId) continue;
    const profile = await getPublicProfile(id, now);
    if (profile) members[id] = profile;
  }
  const otherId = otherMember(thread, memberId);
  return {
    ...base,
    members,
    stay: thread.stayId
      ? ((await stayViewFor(memberId, thread.stayId, now)) ?? undefined)
      : undefined,
    blocked: !!otherId && isBlocked(memberId, otherId),
    blockedBy: !!otherId && isBlocked(otherId, memberId),
    flagged: thread.messages.some((m) => m.flags?.length),
  };
}

/** The guest sees her stay; a host sees it too, from the stays list (hosting is Maryam's). */
async function stayViewFor(memberId: string, stayId: string, now: Date) {
  const guestView = await getStay(memberId, stayId, now);
  if (guestView) return guestView;
  const stay = await stayStore().get(stayId);
  return stay ? getStay(stay.guestId, stayId, now) : null;
}

export async function markRead(memberId: string, threadId: string, now: Date): Promise<void> {
  const thread = find(memberId, threadId);
  if (thread) thread.readAt[memberId] = now.toISOString();
}

export type SendResult =
  { ok: true; message: Message } | { ok: false; reason: MessageError | 'notFound' | 'blocked' };

export async function sendMessage(
  memberId: string,
  threadId: string,
  body: string,
  now: Date,
): Promise<SendResult> {
  const thread = find(memberId, threadId);
  if (!thread) return { ok: false, reason: 'notFound' };
  const error = validateMessage(body);
  if (error) return { ok: false, reason: error };
  const otherId = otherMember(thread, memberId);
  if (otherId && (isBlocked(memberId, otherId) || isBlocked(otherId, memberId))) {
    return { ok: false, reason: 'blocked' };
  }
  const flags = scan(body);
  const message: Message = {
    id: `msg-${threadId}-${thread.messages.length + 1}-${now.getTime()}`,
    senderId: memberId,
    body: body.trim(),
    sentAt: now.toISOString(),
    ...(flags.length ? { flags } : {}),
  };
  thread.messages.push(message);
  thread.readAt[memberId] = message.sentAt;
  await pauseIfDangerous(memberId, flags, now);
  return { ok: true, message };
}

/**
 * The safety scan plus the moderators' trigger words (admin > Moderation rules). A
 * message goes to a person only when its score is above the line the supervisors set.
 */
function scan(body: string): ScanFlag[] {
  const flags: ScanFlag[] = scanMessage(body);
  if (
    findTriggers(
      body,
      rules.triggerWords,
      rules.neverFlag.map((n) => n.phrase),
    ).length > 0
  ) {
    flags.push('trigger');
  }
  return flagScore(flags) > rules.reviewAbove ? flags : [];
}

/** Above the pause line, the sender is held at once and the desk looks (Stage 1.8). */
async function pauseIfDangerous(memberId: string, flags: ScanFlag[], now: Date) {
  if (rules.pauseAbove === null || flagScore(flags) <= rules.pauseAbove) return;
  const sender = await memberStore().get(memberId);
  if (!sender || sender.standing === 'banned' || sender.standing === 'onHold') return;
  await memberStore().update(memberId, { standing: 'onHold' });
  holds[memberId] = {
    by: 'system',
    at: now.toISOString(),
    reason: 'rules',
    message: 'Your messages are paused while we look at one of them.',
  };
}

export type ReportResult =
  { ok: true; reference: string; urgent: boolean } | { ok: false; reason: 'notFound' | 'tooLong' };

/** Report a message. The reported woman is never told who sent it. */
export async function reportMessage(
  memberId: string,
  threadId: string,
  messageId: string,
  category: ReportCategory,
  details: string,
  now: Date,
): Promise<ReportResult> {
  const thread = find(memberId, threadId);
  const message = thread?.messages.find((m) => m.id === messageId && m.senderId !== memberId);
  const reporter = await getMember(memberId);
  if (!thread || !message || !reporter) return { ok: false, reason: 'notFound' };
  const result = await fileReport(
    reporter,
    { kind: 'message', threadId, messageId },
    category,
    details,
    now,
  );
  if (result.ok) return result;
  return { ok: false, reason: result.reason === 'tooLong' ? 'tooLong' : 'notFound' };
}

/** A confirmed stay that is not over yet: she must cancel it before blocking. */
export async function activeStayWith(
  memberId: string,
  otherId: string,
  now: Date,
): Promise<Stay | undefined> {
  const hosts = new Map((await listingStore().all()).map((r) => [r.host.id, r.host.hostId]));
  return (await stayStore().all()).find((s) => {
    const host = hosts.get(s.listingId);
    const pair = [s.guestId, host];
    return (
      pair.includes(memberId) && pair.includes(otherId) && currentStatus(s, now) === 'confirmed'
    );
  });
}

export type BlockResult = { ok: true } | { ok: false; reason: 'notFound' | 'activeStay' };

/** She blocks the other member of a stay chat. She is not told. */
export async function blockMember(
  memberId: string,
  otherId: string,
  now: Date,
): Promise<BlockResult> {
  if (otherId === memberId || !(await getPublicProfile(otherId, now))) {
    return { ok: false, reason: 'notFound' };
  }
  if (await activeStayWith(memberId, otherId, now)) return { ok: false, reason: 'activeStay' };
  if (!isBlocked(memberId, otherId)) blocks.push({ blockerId: memberId, blockedId: otherId });
  return { ok: true };
}

export async function unblockMember(memberId: string, otherId: string): Promise<void> {
  const i = blocks.findIndex((b) => b.blockerId === memberId && b.blockedId === otherId);
  if (i >= 0) blocks.splice(i, 1);
}
