import { NextResponse, type NextRequest } from 'next/server';
import { isMemberPath, isVisitorPath, SESSION_COOKIE } from '@/lib/session';

/**
 * Members-only pages send a visitor to sign in (and back afterwards); sign in and join
 * send a signed-in member home. Pages stay static: only this check reads the cookie.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = request.cookies.has(SESSION_COOKIE);
  if (!signedIn && isMemberPath(pathname)) {
    const url = new URL('/sign-in', request.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (signedIn && isVisitorPath(pathname)) {
    return NextResponse.redirect(new URL('/home', request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Pages only: not Next's own files, images or other files with an extension.
  matcher: ['/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)'],
};
