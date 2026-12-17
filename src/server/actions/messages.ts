'use server';

import { revalidatePath } from 'next/cache';
import type { ReportCategory } from '@/types/message';
import { routes } from '@/lib/routes';
import { mockLatency } from '../mock/latency';
import {
  activeStayWith,
  blockMember,
  markRead,
  otherMemberIn,
  reportMessage,
  sendMessage,
  unblockMember,
  type BlockResult,
  type ReportResult,
  type SendResult,
} from '../services/messages';
import { getActingMember, getCurrentMember } from '../services/session';
import { cancel, markTermsAgreed, type TermsResult } from '../services/stays';

/**
 * Server Actions are public endpoints: the member is read on the server, and each
 * service checks she is in the chat before reading or changing anything.
 */

function refresh(threadId: string) {
  revalidatePath(routes.messages);
  revalidatePath(routes.thread(threadId));
}

export async function sendMessageAction(threadId: string, body: string): Promise<SendResult> {
  await mockLatency(400);
  const member = await getActingMember();
  const result = await sendMessage(member.id, threadId, body, new Date());
  if (result.ok) refresh(threadId);
  return result;
}

export async function markReadAction(threadId: string): Promise<void> {
  const member = await getCurrentMember();
  await markRead(member.id, threadId, new Date());
  revalidatePath(routes.messages);
}

export async function reportMessageAction(
  threadId: string,
  messageId: string,
  category: ReportCategory,
  details: string,
): Promise<ReportResult> {
  await mockLatency();
  const member = await getCurrentMember();
  return reportMessage(member.id, threadId, messageId, category, details, new Date());
}

/** The other member of a stay chat she is in. */
async function otherInThread(threadId: string) {
  const member = await getCurrentMember();
  return { member, otherId: await otherMemberIn(member.id, threadId) };
}

export async function blockAction(threadId: string): Promise<BlockResult> {
  await mockLatency();
  const { member, otherId } = await otherInThread(threadId);
  if (!otherId) return { ok: false, reason: 'notFound' };
  const result = await blockMember(member.id, otherId, new Date());
  if (result.ok) refresh(threadId);
  return result;
}

/** "Cancel stay and block": cancels her confirmed stay with the other member, then blocks. */
export async function cancelAndBlockAction(threadId: string, note: string): Promise<BlockResult> {
  await mockLatency();
  const { member, otherId } = await otherInThread(threadId);
  if (!otherId) return { ok: false, reason: 'notFound' };
  const now = new Date();
  const stay = await activeStayWith(member.id, otherId, now);
  if (stay) {
    const cancelled = await cancel(member.id, stay.id, note, now);
    if (!cancelled.ok) return { ok: false, reason: 'activeStay' };
    revalidatePath(routes.myStays);
    revalidatePath(routes.stay(stay.id));
  }
  const result = await blockMember(member.id, otherId, now);
  if (result.ok) refresh(threadId);
  return result;
}

export async function unblockAction(threadId: string): Promise<{ ok: boolean }> {
  await mockLatency();
  const { member, otherId } = await otherInThread(threadId);
  if (!otherId) return { ok: false };
  await unblockMember(member.id, otherId);
  refresh(threadId);
  return { ok: true };
}

/** "We agreed how I pay", from a paid stay's chat. */
export async function termsAgreedAction(threadId: string, stayId: string): Promise<TermsResult> {
  await mockLatency(300);
  const result = await markTermsAgreed((await getCurrentMember()).id, stayId, new Date());
  if (result.ok) refresh(threadId);
  return result;
}
