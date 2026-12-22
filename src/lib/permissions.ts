import { isStaff, type Role } from './account-rules';

/**
 * Who may open which pages (D-36). Everything not listed is open to everyone: the
 * landing page, search, listings, travel plans, events and the trust pages.
 *
 * - Guest (traveler): stays, messages, account, travel plans, events. No hosting.
 * - Host: hosting, messages, account, travel plans, events. Does not book stays.
 * - Both: everything a guest and a host can do.
 * - Admin (staff): the admin console only; the member app is for members.
 * Posting a travel plan or an event is open to every verified member (D-18).
 */
export type Need = 'member' | 'traveler' | 'host' | 'staff';

const RULES: Array<[RegExp, Need]> = [
  [/^\/admin(\/|$)/, 'staff'],
  [/^\/staff-check$/, 'staff'],
  [/^\/account\/hosting(\/|$)/, 'host'],
  [/^\/listing\/[^/]+\/request$/, 'traveler'],
  [/^\/account\/stays(\/|$)/, 'traveler'],
  [/^\/report$/, 'member'],
  [/^\/messages(\/|$)/, 'member'],
  [/^\/account(\/|$)/, 'member'],
  [/^\/members\//, 'member'],
  [/^\/verify$/, 'member'],
  [/^\/join\/profile$/, 'member'],
  [/^\/plans\/new$/, 'member'],
  [/^\/events\/new$/, 'member'],
  [/^\/plans\/[^/]+\/edit$/, 'member'],
  [/^\/events\/[^/]+\/edit$/, 'member'],
  [/^\/events\/[^/]+\/attendees$/, 'member'],
];

/**
 * Console pages only admins open; a moderator gets "not found". The pages check the same
 * thing themselves (`requireStaff`, src/server/services/admin/core.ts).
 */
const ADMIN_ONLY = [
  /^\/admin\/audit(\/|$)/,
  /^\/admin\/rules(\/|$)/,
  /^\/admin\/requests(\/|$)/,
  /^\/admin\/search(\/|$)/,
  /^\/admin\/flagged(\/|$)/,
  /^\/admin\/staff(\/|$)/,
  /^\/admin\/roles(\/|$)/,
  /^\/admin\/announcements(\/|$)/,
];

/** Sign in and join make no sense once she is signed in. */
const VISITOR_ONLY = [/^\/sign-in(\/|$)/, /^\/join$/];

export function needFor(path: string): Need | null {
  return RULES.find(([pattern]) => pattern.test(path))?.[1] ?? null;
}

/** Where she starts once signed in. */
export function homeFor(roles: readonly Role[]): string {
  return isStaff(roles) ? '/admin' : '/';
}

export type Decision =
  { kind: 'allow' } | { kind: 'signIn' } | { kind: 'redirect'; to: string } | { kind: 'notFound' };

/** What happens when someone opens `path`: `roles` is null for a visitor. */
export function decide(path: string, roles: readonly Role[] | null): Decision {
  const need = needFor(path);
  // The admin console answers "not found" to everyone but staff: no hint that it exists.
  if (need === 'staff' && !(roles && isStaff(roles))) return { kind: 'notFound' };
  if (roles && !roles.includes('admin') && ADMIN_ONLY.some((pattern) => pattern.test(path))) {
    return { kind: 'notFound' };
  }
  if (!roles) return need ? { kind: 'signIn' } : { kind: 'allow' };
  if (VISITOR_ONLY.some((pattern) => pattern.test(path))) {
    return { kind: 'redirect', to: homeFor(roles) };
  }
  if (!need) return { kind: 'allow' };
  if (isStaff(roles))
    return need === 'staff' ? { kind: 'allow' } : { kind: 'redirect', to: '/admin' };
  if (need === 'member') return { kind: 'allow' };
  const has = need !== 'staff' && roles.includes(need);
  return has ? { kind: 'allow' } : { kind: 'redirect', to: `/no-access/${need}` };
}

/** Whether she may use a part of the app, for showing or hiding links to it. */
export function can(roles: readonly Role[] | null, need: Need): boolean {
  if (!roles) return false;
  if (need === 'staff') return isStaff(roles);
  if (isStaff(roles)) return false;
  return need === 'member' || roles.includes(need);
}

/** Staff sessions end after a shift's length, however active (section 2.2, Phase 9). */
export const STAFF_SESSION_HOURS = 12;

/** True when this staff session is older than 12 hours. Members' sessions are not affected. */
export function staffSessionExpired(roles: readonly Role[], startedAt: Date, now: Date): boolean {
  return isStaff(roles) && now.getTime() - startedAt.getTime() >= STAFF_SESSION_HOURS * 3_600_000;
}
