import 'server-only';
import { groupThreadId, MASKAN_SENDER, stayThreadId } from '@/lib/message-rules';
import type { Message } from '@/types/message';
import type { Stay } from '@/types/stay';
import { listingStore } from '../store/listings';
import { messageStore } from '../store/messages';

/**
 * Opening chats and posting notices into them, for the stays, hosting, plans and events
 * services. Kept apart from the messages service, which reads stays, so they can post
 * without importing each other.
 */

export function newMessage(senderId: string, body: string, now: Date): Message {
  return { id: crypto.randomUUID(), senderId, body, sentAt: now.toISOString() };
}

/** A stay's chat, opened with her request, between the guest and the host. */
export async function openStayThread(stay: Stay): Promise<string> {
  const id = stayThreadId(stay.id);
  const hostId = (await listingStore().get(stay.listingId))?.host.hostId;
  if (!hostId) return id;
  await messageStore().create({
    id,
    kind: 'stay',
    memberIds: [stay.guestId, hostId],
    stayId: stay.id,
    messages: stay.message ? [newMessage(stay.guestId, stay.message, new Date(stay.sentAt))] : [],
    readAt: { [stay.guestId]: stay.sentAt },
  });
  return id;
}

/** Posts into a stay's chat: a host's question, her answer, a cancel note. */
export async function postToStay(
  stay: Stay,
  senderId: string,
  body: string,
  now: Date,
): Promise<void> {
  const text = body.trim();
  if (!text) return;
  const id = await openStayThread(stay);
  await messageStore().addMessage(id, newMessage(senderId, text, now));
}

/**
 * A notice from Maskan in a stay's chat, which both women see. The id is fixed by the
 * caller, so a job that runs twice posts it once.
 */
export async function postNotice(stay: Stay, id: string, body: string, at: Date): Promise<void> {
  const threadId = await openStayThread(stay);
  await messageStore().addMessage(threadId, {
    id,
    senderId: MASKAN_SENDER,
    body,
    sentAt: at.toISOString(),
  });
}

/** Adds women to a plan's or event's group chat, opening it if needed. */
export async function joinGroupThread(
  kind: 'plan' | 'event',
  id: string,
  title: string,
  memberIds: string[],
): Promise<string> {
  const threadId = groupThreadId(kind, id);
  const thread = await messageStore().get(threadId);
  if (!thread) {
    await messageStore().create({ id: threadId, kind, title, memberIds, messages: [], readAt: {} });
    return threadId;
  }
  const missing = memberIds.filter((m) => !thread.memberIds.includes(m));
  if (missing.length > 0) await messageStore().addMembers(threadId, missing);
  return threadId;
}

export async function leaveGroupThread(
  kind: 'plan' | 'event',
  id: string,
  memberId: string,
): Promise<void> {
  await messageStore().removeMember(groupThreadId(kind, id), memberId);
}

/** Posts a notice into a group chat, such as "Fatima cancelled the plan". */
export async function postToGroup(
  kind: 'plan' | 'event',
  id: string,
  senderId: string,
  body: string,
  now: Date,
): Promise<void> {
  const threadId = groupThreadId(kind, id);
  if (!(await messageStore().get(threadId))) return;
  await messageStore().addMessage(threadId, newMessage(senderId, body, now));
}
