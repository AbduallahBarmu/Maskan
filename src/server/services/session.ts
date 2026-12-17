import 'server-only';
import { headers } from 'next/headers';
import { connection } from 'next/server';
import { cache } from 'react';
import { can, type Need } from '@/lib/permissions';
import type { Member } from '@/types/member';
import { getAuth } from '../auth';
import { getMember } from './members';
import { canAct } from './reports';

/**
 * Who is looking: the signed-in account, or null for a visitor. Reads the session cookie
 * (Better Auth checks its signature and finds the session in the database), so call it
 * inside a Suspense boundary. Read once per request however many components ask.
 */
export const getViewer = cache(async (): Promise<Member | null> => {
  // Wait for the real request: Better Auth reads the clock and the database, and a
  // session belongs to one visit, so none of this may run while Next prefetches or
  // prerenders (headers alone are not enough: they exist during a prefetch too).
  await connection();
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  const member = session ? await getMember(session.user.id) : undefined;
  // A deleted account counts as signed out.
  return member && !member.deletedAt ? member : null;
});

/**
 * The signed-in member taking part in plans and events, or null. Staff browse these
 * pages but do not join, so they see them as a visitor does.
 */
export async function getMemberViewer(): Promise<Member | null> {
  const viewer = await getViewer();
  return viewer && can(viewer.roles, 'member') ? viewer : null;
}

/**
 * The signed-in account, for pages and actions that need `need` (src/lib/permissions.ts):
 * any member by default, or a traveler, a host or staff. The proxy already keeps other
 * accounts off those pages; this also guards server actions, which can be called directly.
 */
export async function getCurrentMember(need: Need = 'member'): Promise<Member> {
  const member = await getViewer();
  if (!member) throw new Error('No one is signed in.');
  if (!can(member.roles, need)) throw new Error(`This account may not do this (needs ${need}).`);
  return member;
}

/**
 * As getCurrentMember, for actions an account on hold may not take: book, host, message,
 * post or join (Stage 1.7). Cancelling, reporting and her own settings stay open.
 */
export async function getActingMember(need: Need = 'member'): Promise<Member> {
  const member = await getCurrentMember(need);
  if (!canAct(member)) throw new Error('This account is on hold.');
  return member;
}

/** The host on the hosting pages and in host actions. */
export async function getHostingMember(): Promise<Member> {
  return getCurrentMember('host');
}
