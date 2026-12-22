import 'server-only';
import {
  MASKAN_SENDER,
  scanMessage,
  sortThreads,
  stayThreadId,
  unreadCount,
  validateMessage,
  type MessageError,
} from '@/lib/message-rules';
import { currentStatus } from '@/lib/stay-rules';
import type { PublicProfile } from '@/types/member';
import type { Message, ReportCategory, ScanFlag, Thread } from '@/types/message';
import type { Stay } from '@/types/stay';
import { messageStore } from '../store/messages';
import { getMember, getPublicProfile } from './members';
import { notify } from './notices';
import { fileReport } from './reports';
import { getStay, type StayView } from './stays';
import { findTriggers, flagScore } from '@/lib/admin-rules';
import { adminStore } from '../store/admin';
import { listingStore } from '../store/listings';
import { memberStore } from '../store/members';
import { stayStore } from '../store/stays';

/**
 * Messages service: chats through the message store. New messages arriving over
 * realtime (Ably) come later; these functions keep the same shape.
 */

/** The chat for a stay, for "Message Maryam" buttons. It opened with her request. */
export function threadIdForStay(stay: Stay): string {
  return stayThreadId(stay.id);
}

export interface ThreadSummary {
  thread: Thread;
  /** Who she is talking to: the other member of a stay chat. */
  other?: PublicProfile;
  /** Display name: the other member, or the plan or event name. */
  name: string;
  photo?: string;
  last?: Message;
  unread: number;
  /** Group chats: the first two other members, for the stacked avatars. */
  faces?: Array<{ name: string; photo?: string }>;
  /** Group chats: the first name of another member who wrote the last message. */
  lastFrom?: string;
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

/** The chat, if she is in it now. */
async function find(memberId: string, threadId: string): Promise<Thread | undefined> {
  const thread = await messageStore().get(threadId);
  return thread?.memberIds.includes(memberId) ? thread : undefined;
}

function otherMember(thread: Thread, memberId: string): string | undefined {
  return thread.kind === 'stay' ? thread.memberIds.find((id) => id !== memberId) : undefined;
}

export function isBlocked(blockerId: string, blockedId: string): Promise<boolean> {
  return messageStore().isBlocked(blockerId, blockedId);
}

async function summary(thread: Thread, memberId: string, now: Date): Promise<ThreadSummary> {
  const otherId = otherMember(thread, memberId);
  const other = (otherId && (await getPublicProfile(otherId, now))) || undefined;
  const last = thread.messages.at(-1);
  const base: ThreadSummary = {
    thread,
    other,
    name: thread.title ?? other?.firstName ?? '',
    photo: other?.photo,
    last,
    unread: unreadCount(thread, memberId),
  };
  if (thread.kind === 'stay') return base;
  const faces: NonNullable<ThreadSummary['faces']> = [];
  for (const id of thread.memberIds.filter((id) => id !== memberId).slice(0, 2)) {
    const profile = await getPublicProfile(id, now);
    if (profile) faces.push({ name: profile.firstName, photo: profile.photo });
  }
  const lastFrom =
    !last || last.senderId === memberId || last.senderId === MASKAN_SENDER
      ? undefined
      : (await getPublicProfile(last.senderId, now))?.firstName;
  return { ...base, faces, lastFrom };
}

/** Her inbox, newest first. Chats with someone she blocked are hidden. */
export async function getThreads(memberId: string, now: Date): Promise<ThreadSummary[]> {
  const blocked = new Set(await messageStore().blockedBy(memberId));
  const visible = sortThreads(await messageStore().forMember(memberId)).filter((t) => {
    const other = otherMember(t, memberId);
    return !other || !blocked.has(other);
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
  const thread = await find(memberId, threadId);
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
    blocked: !!otherId && (await isBlocked(memberId, otherId)),
    blockedBy: !!otherId && (await isBlocked(otherId, memberId)),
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
  const thread = await find(memberId, threadId);
  if (thread) await messageStore().markRead(threadId, memberId, now.toISOString());
}

export type SendResult =
  { ok: true; message: Message } | { ok: false; reason: MessageError | 'notFound' | 'blocked' };

export async function sendMessage(
  memberId: string,
  threadId: string,
  body: string,
  now: Date,
): Promise<SendResult> {
  const thread = await find(memberId, threadId);
  if (!thread) return { ok: false, reason: 'notFound' };
  const error = validateMessage(body);
  if (error) return { ok: false, reason: error };
  const otherId = otherMember(thread, memberId);
  if (otherId && ((await isBlocked(memberId, otherId)) || (await isBlocked(otherId, memberId)))) {
    return { ok: false, reason: 'blocked' };
  }
  const flags = await scan(body);
  const message: Message = {
    id: crypto.randomUUID(),
    senderId: memberId,
    body: body.trim(),
    sentAt: now.toISOString(),
    ...(flags.length ? { flags } : {}),
  };
  await messageStore().addMessage(threadId, message);
  await pauseIfDangerous(memberId, flags, now);
  return { ok: true, message };
}

/**
 * The safety scan plus the moderators' trigger words (admin > Moderation rules). A
 * message goes to a person only when its score is above the line the supervisors set.
 */
async function scan(body: string): Promise<ScanFlag[]> {
  const rules = await adminStore().rules();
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
  if (flags.length === 0) return;
  const { pauseAbove } = await adminStore().rules();
  if (pauseAbove === null || flagScore(flags) <= pauseAbove) return;
  const sender = await memberStore().get(memberId);
  if (!sender || sender.standing === 'banned' || sender.standing === 'onHold') return;
  const message = 'Your account is on hold while we look at one of your messages.';
  await adminStore().changeStanding(memberId, 'onHold', {
    set: {
      kind: 'hold',
      decision: { by: 'system', at: now.toISOString(), reason: 'rules', message },
    },
  });
  await notify(memberId, { kind: 'hold', by: 'system', text: message }, now);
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
  const thread = await find(memberId, threadId);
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
  await messageStore().block(memberId, otherId);
  return { ok: true };
}

export async function unblockMember(memberId: string, otherId: string): Promise<void> {
  await messageStore().unblock(memberId, otherId);
}

/** The other member of a stay chat she is in, for block and unblock. */
export async function otherMemberIn(
  memberId: string,
  threadId: string,
): Promise<string | undefined> {
  const thread = await find(memberId, threadId);
  return thread ? otherMember(thread, memberId) : undefined;
}
