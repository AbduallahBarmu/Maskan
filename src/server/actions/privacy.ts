'use server';

import type { CodeCheck } from '@/lib/account-rules';
import { confirmOwnCode, forgetSignIn, sendCode, type CodeSent } from '../services/auth';
import { deleteAccount, upcomingStays, type DeleteResult } from '../services/privacy';
import { getCurrentMember } from '../services/session';

export type StartDeleteResult =
  ({ ok: true } & CodeSent) | { ok: false; reason: 'upcomingStays'; count: number };

/**
 * Step 1 of deleting her account: refused while stays are still to come, otherwise a
 * one-time code goes to her sign-in email or phone.
 */
export async function startDeleteAccountAction(): Promise<StartDeleteResult> {
  const member = await getCurrentMember();
  const now = new Date();
  const count = await upcomingStays(member.id, now);
  if (count > 0) return { ok: false, reason: 'upcomingStays', count };
  return { ok: true, ...(await sendCode(member.contact, 'deleteAccount', now)) };
}

export type ConfirmDeleteResult =
  DeleteResult | { ok: false; reason: 'code'; check: Exclude<CodeCheck, { ok: true }> };

/** Step 2: with the right code, deletes her account and ends the session. */
export async function deleteAccountAction(
  challengeId: string,
  code: string,
): Promise<ConfirmDeleteResult> {
  const member = await getCurrentMember();
  const now = new Date();
  const check = await confirmOwnCode(challengeId, member.contact, 'deleteAccount', code, now);
  if (!check.ok) return { ok: false, reason: 'code', check };
  const result = await deleteAccount(member, now);
  // Ends every session (this one too), removes her password and frees her contact. The
  // page is not refreshed here: it is for members, and the goodbye's link loads anew.
  if (result.ok) await forgetSignIn(member.id);
  return result;
}
