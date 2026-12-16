import { NextResponse, type NextRequest } from 'next/server';
import { decide } from '@/lib/permissions';
import { SESSION_COOKIE } from '@/lib/session';
import { rolesOf } from '@/server/mock/accounts';

/**
 * Sends each page request where its account may go (src/lib/permissions.ts): visitors to
 * sign in and back, signed-in members away from sign in and join, and each account away
 * from pages its role does not allow. Pages stay static: only this check reads the cookie.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const id = request.cookies.get(SESSION_COOKIE)?.value;
  const decision = decide(pathname, id ? rolesOf(id) : null);
  if (decision.kind === 'signIn') {
    const url = new URL('/sign-in', request.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (decision.kind === 'redirect') return NextResponse.redirect(new URL(decision.to, request.url));
  return NextResponse.next();
}

export const config = {
  // Pages only: not Next's own files, images or other files with an extension.
  matcher: ['/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)'],
};
