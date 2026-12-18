import { NextResponse, type NextRequest } from 'next/server';
import type { Role } from '@/lib/account-rules';
import { decide, needFor, staffSessionExpired } from '@/lib/permissions';
import { getAuth } from '@/server/auth';
import { sessionChecked } from '@/server/services/staff-check';
import { memberStore } from '@/server/store/members';

/**
 * Sends each page request where its account may go (src/lib/permissions.ts): visitors to
 * sign in and back, signed-in members away from sign in and join, and each account away
 * from pages its role does not allow. Pages stay static: only this check reads the session.
 * Pages and server actions check again themselves (src/server/services/session.ts).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const roles = await rolesOf(request);
  // A staff session past its 12 hours counts as signed out; the console asks her to sign in.
  const decision =
    roles !== 'expired'
      ? decide(pathname, roles)
      : needFor(pathname) === 'staff'
        ? ({ kind: 'signIn' } as const)
        : decide(pathname, null);
  if (decision.kind === 'signIn') {
    const url = new URL('/sign-in', request.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (decision.kind === 'redirect') return NextResponse.redirect(new URL(decision.to, request.url));
  // Staff open the console only once this session's second step is done.
  if (
    decision.kind === 'allow' &&
    needFor(pathname) === 'staff' &&
    pathname !== '/staff-check' &&
    !(await secondStepDone(request))
  ) {
    return NextResponse.redirect(new URL('/staff-check', request.url));
  }
  // A path with no page: Next answers with the not-found page and a 404, as for any
  // address that does not exist.
  if (decision.kind === 'notFound') {
    return NextResponse.rewrite(new URL('/_no-such-page', request.url));
  }
  return NextResponse.next();
}

/**
 * The signed-in account's roles, null for a visitor or a deleted account, or 'expired' for
 * a staff session older than 12 hours (pages then end it).
 */
async function rolesOf(request: NextRequest): Promise<Role[] | null | 'expired'> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return null;
  const member = await memberStore().get(session.user.id);
  if (!member || member.deletedAt) return null;
  if (staffSessionExpired(member.roles, new Date(session.session.createdAt), new Date())) {
    return 'expired';
  }
  return member.roles;
}

async function secondStepDone(request: NextRequest): Promise<boolean> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  return !!session && (await sessionChecked(session.session.id));
}

export const config = {
  // Pages only: not Next's own files, images or other files with an extension.
  matcher: ['/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)'],
};
