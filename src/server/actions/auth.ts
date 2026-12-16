'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { CodeCheck, JoinChoice, SignUpInput } from '@/lib/account-rules';
import { routes } from '@/lib/routes';
import { SESSION_COOKIE } from '@/lib/session';
import { SIGNED_IN_MEMBER_ID } from '../mock/members';
import { mockLatency } from '../mock/latency';
import {
  codeSignsIn,
  resendCode,
  resetPassword,
  sendCode,
  signInWithPassword,
  startSignUp,
  verifyCode,
  type CodeSent,
  type ResetResult,
  type SignInResult,
  type SignUpResult,
} from '../services/auth';

/** Step 1 of sign up: check the form and send a code. */
export async function signUpAction(input: SignUpInput): Promise<SignUpResult> {
  await mockLatency();
  return startSignUp(input, new Date());
}

/** Step 2 of sign up. Stored with the account in Phase 2; nothing to keep yet. */
export async function chooseRolesAction(choice: JoinChoice): Promise<{ ok: true }> {
  void choice;
  await mockLatency(300);
  return { ok: true };
}

export async function verifyCodeAction(challengeId: string, code: string): Promise<CodeCheck> {
  await mockLatency();
  const result = await verifyCode(challengeId, code, new Date());
  if (result.ok && codeSignsIn(challengeId)) await startSession();
  return result;
}

export async function resendCodeAction(challengeId: string): Promise<CodeSent | null> {
  await mockLatency(300);
  return resendCode(challengeId, new Date());
}

export async function signInAction(contact: string, password: string): Promise<SignInResult> {
  await mockLatency();
  const result = await signInWithPassword(contact, password);
  if (result.ok) await startSession();
  return result;
}

/** Ends the session and goes back to the landing page with the visitor menu. */
export async function signOutAction(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect(routes.home);
}

/** "Send me a one-time code" and "I forgot my password" both start here. */
export async function sendSignInCodeAction(
  contact: string,
  purpose: 'signIn' | 'reset',
): Promise<CodeSent | { error: 'invalid' }> {
  await mockLatency(300);
  try {
    return await sendCode(contact, purpose, new Date());
  } catch {
    return { error: 'invalid' };
  }
}

export async function resetPasswordAction(
  challengeId: string,
  password: string,
): Promise<ResetResult> {
  await mockLatency();
  return resetPassword(challengeId, password);
}

/**
 * Signs her in. Until real accounts exist (Phase 2) everyone signs in as the sample
 * member, and the cookie only says "signed in". TODO(Phase 2): a real, signed session.
 */
async function startSession() {
  (await cookies()).set(SESSION_COOKIE, SIGNED_IN_MEMBER_ID, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}
