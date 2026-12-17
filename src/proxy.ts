import { NextResponse, type NextRequest } from 'next/server';
import type { Role } from '@/lib/account-rules';
import { decide } from '@/lib/permissions';
import { getAuth } from '@/server/auth';
import { memberStore } from '@/server/store/members';

/**
 * Sends each page request where its account may go (src/lib/permissions.ts): visitors to
 * sign in and back, signed-in members away from sign in and join, and each account away
 * from pages its role does not allow. Pages stay static: only this check reads the session.
 * Pages and server actions check again themselves (src/server/services/session.ts).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const decision = decide(pathname, await rolesOf(request));
  if (decision.kind === 'signIn') {
    const url = new URL('/sign-in', request.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (decision.kind === 'redirect') return NextResponse.redirect(new URL(decision.to, request.url));
  // A path with no page: Next answers with the not-found page and a 404, as for any
  // address that does not exist.
  if (decision.kind === 'notFound') {
    return NextResponse.rewrite(new URL('/_no-such-page', request.url));
  }
  return NextResponse.next();
}

/** The signed-in account's roles, or null for a visitor or a deleted account. */
async function rolesOf(request: NextRequest): Promise<Role[] | null> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return null;
  const member = await memberStore().get(session.user.id);
  return member && !member.deletedAt ? member.roles : null;
}

export const config = {
  // Pages only: not Next's own files, images or other files with an extension.
  matcher: ['/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)'],
};
