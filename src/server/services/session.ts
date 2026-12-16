import 'server-only';
import { cookies } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/session';
import type { Member } from '@/types/member';
import { MOCK_MODE } from '@/lib/mock-mode';
import { HOSTING_MEMBER_ID, SIGNED_IN_MEMBER_ID } from '../mock/members';
import { threads } from '../mock/messages';
import { getMember } from './members';

/**
 * Who is looking: the signed-in member, or null for a visitor. Reads the session
 * cookie, so call it inside a Suspense boundary. Pages that only members can open
 * (see src/lib/session.ts) can use getCurrentMember instead.
 */
export async function getViewer(): Promise<Member | null> {
  const signedIn = (await cookies()).has(SESSION_COOKIE);
  return signedIn ? getCurrentMember() : null;
}

/**
 * The signed-in member. Until sign-in exists (Phase 2) this is always the sample
 * member, so it reads no cookies and every page can stay static.
 */
export async function getCurrentMember(): Promise<Member> {
  const member = await getMember(SIGNED_IN_MEMBER_ID);
  if (!member) throw new Error('The sample signed-in member is missing.');
  return member;
}

/**
 * The host whose hosting pages are shown. Until sign-in exists this is a sample host,
 * so the dashboard has requests to answer. TODO(Phase 2): the signed-in member.
 */
export async function getHostingMember(): Promise<Member> {
  const member = await getMember(HOSTING_MEMBER_ID);
  if (!member) throw new Error('The sample host is missing.');
  return member;
}

/**
 * Who reads and writes in a chat. In testing, the hosting pages act as Maryam, so a chat
 * Layla is not in but Maryam is opens as Maryam. TODO(Phase 2): always the signed-in member.
 */
export async function getChatMember(threadId: string): Promise<Member> {
  const me = await getCurrentMember();
  if (!MOCK_MODE) return me;
  const thread = threads.find((t) => t.id === threadId);
  if (thread && !thread.memberIds.includes(me.id) && thread.memberIds.includes(HOSTING_MEMBER_ID)) {
    return getHostingMember();
  }
  return me;
}
