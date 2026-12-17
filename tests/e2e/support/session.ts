import { readFileSync } from 'node:fs';
import type { BrowserContext } from '@playwright/test';
import { accounts } from './accounts';
import { AUTH_DIR } from './env';

export { accounts };

/** A browser with no session: the visitor menu, and members-only pages ask to sign in. */
export const signedOut = { cookies: [], origins: [] };

/**
 * A browser signed in to one account, for `test.use({ storageState: ... })`: a file the
 * global setup wrote, with a real session for that account in the test database.
 */
export function signedInAs(account: keyof typeof accounts): string {
  return `${AUTH_DIR}/${account}.json`;
}

function cookieFor(memberId: string) {
  const cookies = JSON.parse(readFileSync(`${AUTH_DIR}/cookies.json`, 'utf8')) as Record<
    string,
    string
  >;
  const value = cookies[memberId];
  if (!value) throw new Error(`No test session for ${memberId}`);
  return {
    name: 'maskan.session_token',
    value,
    domain: 'localhost',
    path: '/',
    expires: -1,
    httpOnly: true,
    secure: false,
    sameSite: 'Lax' as const,
  };
}

/** Switches the browser to another account part way through a test. */
export async function switchTo(context: BrowserContext, account: keyof typeof accounts) {
  await context.addCookies([cookieFor(accounts[account])]);
}

/** Signs the browser in as any sample member, for tests about someone other than the five. */
export async function switchToMember(context: BrowserContext, memberId: string) {
  await context.addCookies([cookieFor(memberId)]);
}
