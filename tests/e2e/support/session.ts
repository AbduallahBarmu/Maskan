import type { BrowserContext } from '@playwright/test';

/** A browser with no session: the visitor menu, and members-only pages ask to sign in. */
export const signedOut = { cookies: [], origins: [] };

/** The test accounts (src/server/mock/members.ts, TEST_ACCOUNTS). */
export const accounts = {
  guest: 'member-layla',
  host: 'member-maryam',
  both: 'member-sena',
  admin: 'staff-admin',
  moderator: 'staff-moderator',
} as const;

function sessionCookie(memberId: string) {
  return {
    name: 'maskan_session',
    value: memberId,
    domain: 'localhost',
    path: '/',
    expires: -1,
    httpOnly: true,
    secure: false,
    sameSite: 'Lax' as const,
  };
}

/** A browser signed in to one account, for `test.use({ storageState: ... })`. */
export function signedInAs(account: keyof typeof accounts) {
  return { cookies: [sessionCookie(accounts[account])], origins: [] };
}

/** Switches the browser to another account part way through a test. */
export async function switchTo(context: BrowserContext, account: keyof typeof accounts) {
  await context.addCookies([sessionCookie(accounts[account])]);
}

/** Signs the browser in as any sample member, for tests about someone other than the five. */
export async function switchToMember(context: BrowserContext, memberId: string) {
  await context.addCookies([sessionCookie(memberId)]);
}
