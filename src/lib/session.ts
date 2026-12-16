/** The cookie that says she is signed in. TODO(Phase 2): a real, signed session. */
export const SESSION_COOKIE = 'maskan_session';

/**
 * Pages only for members. A visitor who opens one is sent to sign in, then back.
 * Everything else (landing, search, listings, travel plans, events, trust pages)
 * can be browsed signed out.
 */
const MEMBER_PATHS: RegExp[] = [
  /^\/home$/,
  /^\/messages(\/|$)/,
  /^\/account(\/|$)/,
  /^\/hosting(\/|$)/,
  /^\/members\//,
  /^\/verify$/,
  /^\/join\/profile$/,
  /^\/listing\/[^/]+\/request$/,
  /^\/plans\/new$/,
  /^\/events\/new$/,
  /^\/events\/[^/]+\/attendees$/,
];

/** Sign in and join make no sense once she is signed in. */
const VISITOR_PATHS: RegExp[] = [/^\/sign-in(\/|$)/, /^\/join$/];

export function isMemberPath(path: string): boolean {
  return MEMBER_PATHS.some((p) => p.test(path));
}

export function isVisitorPath(path: string): boolean {
  return VISITOR_PATHS.some((p) => p.test(path));
}
