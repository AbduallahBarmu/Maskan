import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { isStaff } from '@/lib/account-rules';
import { can, staffSessionExpired, type Need } from '@/lib/permissions';
import { routes } from '@/lib/routes';
import type { Member } from '@/types/member';
import { getAuth } from '../auth';
import { getMember } from './members';
import { canAct } from './reports';
import { endSession, sessionChecked } from './staff-check';

/**
 * Who is looking: the signed-in account, or null for a visitor. Reads the session cookie
 * (Better Auth checks its signature and finds the session in the database), so call it
 * inside a Suspense boundary. Read once per request however many components ask.
 */
export const getViewer = cache(async (): Promise<Member | null> => {
  return (await getSignedIn())?.member ?? null;
});

/** The signed-in account with its session, or null. A staff session ends after 12 hours. */
const getSignedIn = cache(async (): Promise<{ member: Member; sessionId: string } | null> => {
  // Wait for the real request: Better Auth reads the clock and the database, and a
  // session belongs to one visit, so none of this may run while Next prefetches or
  // prerenders (headers alone are not enough: they exist during a prefetch too).
  await connection();
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  const member = session ? await getMember(session.user.id) : undefined;
  // A deleted account counts as signed out.
  if (!session || !member || member.deletedAt) return null;
  if (staffSessionExpired(member.roles, new Date(session.session.createdAt), new Date())) {
    await endSession(member.id, session.session.id);
    return null;
  }
  return { member, sessionId: session.session.id };
});

/**
 * Staff on the staff check page: signed in, before or after the second step. Null for
 * anyone else.
 */
export async function getStaffSignedIn(): Promise<{ member: Member; checked: boolean } | null> {
  const signedIn = await getSignedIn();
  if (!signedIn || !isStaff(signedIn.member.roles)) return null;
  return { member: signedIn.member, checked: await sessionChecked(signedIn.sessionId) };
}

/**
 * Staff who may open the console now, second step done, or null. For routes that send
 * private files: they are not pages, so the proxy does not check them.
 */
export async function getCheckedStaff(): Promise<Member | null> {
  const staff = await getStaffSignedIn();
  return staff?.checked ? staff.member : null;
}

/** The session id, for the staff check action. */
export async function getSessionId(): Promise<string | null> {
  return (await getSignedIn())?.sessionId ?? null;
}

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
  const signedIn = await getSignedIn();
  if (!signedIn) throw new Error('No one is signed in.');
  const { member, sessionId } = signedIn;
  if (!can(member.roles, need)) throw new Error(`This account may not do this (needs ${need}).`);
  // Staff pages and actions wait for the second step (section 2.2).
  if (need === 'staff' && !(await sessionChecked(sessionId))) redirect(routes.staffCheck);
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
