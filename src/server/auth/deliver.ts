import 'server-only';
import { randomInt } from 'node:crypto';
import { CODE_LENGTH, type ContactKind } from '@/lib/account-rules';
import { isLocalDatabase } from '../db/connect';

/**
 * Sends one-time codes. TODO(before launch): email by Resend, SMS by Twilio (D-5). Until
 * then codes are printed in the terminal of `npm run dev`, which is only allowed against
 * a database on this machine: a live server refuses rather than log codes.
 */

function localOnly(): void {
  if (!isLocalDatabase(process.env.DATABASE_URL)) {
    throw new Error('No email or SMS sender is set up yet, so codes cannot be sent here.');
  }
}

/**
 * A new code. Random, except that end-to-end tests may fix it with AUTH_TEST_CODE, which
 * also works only against a database on this machine.
 */
export function newCode(): string {
  const fixed = process.env.AUTH_TEST_CODE;
  if (fixed) {
    localOnly();
    return fixed;
  }
  return String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
}

export type CodeReason = 'signUp' | 'signIn' | 'reset' | 'deleteAccount';

export async function deliverCode(
  contact: string,
  kind: ContactKind,
  code: string,
  reason: CodeReason,
): Promise<void> {
  localOnly();
  console.info(`\n  [Maskan] ${reason} code for ${contact} (${kind}): ${code}\n`);
}
