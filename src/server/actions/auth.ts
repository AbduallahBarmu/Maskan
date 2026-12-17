'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  contactKind,
  type CodeCheck,
  type JoinChoice,
  type SignUpInput,
} from '@/lib/account-rules';
import { routes } from '@/lib/routes';
import { getAuth } from '../auth';
import {
  accountForCode,
  agreeToGuidelines,
  chooseRoles,
  resendCode,
  resetPassword,
  sendCode,
  signInWithPassword,
  startSignUp,
  verifyCode,
  type CodeSent,
  type ResetResult,
  type SignUpResult,
} from '../services/auth';
import { getViewer } from '../services/session';

/** Step 1 of sign up: check the form and send a code. */
export async function signUpAction(input: SignUpInput): Promise<SignUpResult> {
  return startSignUp(input, new Date());
}

/** Step 2 of sign up: the roles are saved with the account when the code is confirmed. */
export async function chooseRolesAction(
  challengeId: string,
  choice: JoinChoice,
): Promise<{ ok: boolean }> {
  return { ok: await chooseRoles(challengeId, choice) };
}

/** Step 3 of sign up, and signing in with a code: a right code starts her session. */
export async function verifyCodeAction(challengeId: string, code: string): Promise<CodeCheck> {
  const now = new Date();
  const result = await verifyCode(challengeId, code, now);
  if (!result.ok) return result;
  const account = await accountForCode(challengeId, now);
  if (account) await startSession(account);
  return result;
}

export async function resendCodeAction(challengeId: string): Promise<CodeSent | null> {
  return resendCode(challengeId, new Date());
}

/** Step 4 of sign up. */
export async function agreeToGuidelinesAction(): Promise<void> {
  const viewer = await getViewer();
  if (viewer) await agreeToGuidelines(viewer.id, new Date());
}

export type SignInAnswer =
  { ok: true } | { ok: false; error: 'wrong' } | { ok: false; error: 'paused'; until: string };

export async function signInAction(contact: string, password: string): Promise<SignInAnswer> {
  const result = await signInWithPassword(contact, password, new Date());
  if (!result.ok) return result;
  await startSession(result.userId);
  return { ok: true };
}

/** Ends the session and goes back to the landing page with the visitor menu. */
export async function signOutAction(): Promise<void> {
  const requestHeaders = await headers();
  await getAuth().api.signOut({ headers: requestHeaders });
  redirect(routes.home);
}

/** "Send me a one-time code" and "I forgot my password" both start here. */
export async function sendSignInCodeAction(
  contact: string,
  purpose: 'signIn' | 'reset',
): Promise<CodeSent | { error: 'invalid' }> {
  if (!contactKind(contact)) return { error: 'invalid' };
  return sendCode(contact, purpose, new Date());
}

export async function resetPasswordAction(
  challengeId: string,
  password: string,
): Promise<ResetResult> {
  return resetPassword(challengeId, password, new Date());
}

/** A signed, http-only session cookie, kept in the database by Better Auth. */
async function startSession(userId: string): Promise<void> {
  const requestHeaders = await headers();
  await getAuth().api.startSession({ body: { userId }, headers: requestHeaders });
}
