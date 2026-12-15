import 'server-only';
import type { Member } from '@/types/member';
import { HOSTING_MEMBER_ID, SIGNED_IN_MEMBER_ID } from '../mock/members';
import { getMember } from './members';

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
