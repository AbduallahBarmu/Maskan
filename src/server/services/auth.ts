import 'server-only';
import {
  checkCode,
  contactKind,
  newChallenge,
  normaliseContact,
  PASSWORD_MIN_LENGTH,
  validateSignUp,
  type CodeChallenge,
  type CodeCheck,
  type ContactKind,
  type SignUpErrors,
  type SignUpInput,
} from '@/lib/account-rules';
import { MOCK_CODE } from '@/lib/mock-mode';
import { members, samplePasswords } from '../mock/members';

/**
 * Accounts and one-time codes. Mock until Phase 2, when this moves to Better Auth
 * with codes sent by Twilio (SMS) and Resend (email). Nothing here sets a session yet.
 */

type CodePurpose = 'signUp' | 'signIn' | 'reset';

interface PendingCode {
  contact: string;
  purpose: CodePurpose;
  challenge: CodeChallenge;
  verified: boolean;
}

const pendingCodes = new Map<string, PendingCode>();

function accountExists(contact: string): boolean {
  const normal = normaliseContact(contact);
  return members.some((member) => normaliseContact(member.contact) === normal);
}

export interface CodeSent {
  challengeId: string;
  sentTo: ContactKind;
}

export async function sendCode(
  contact: string,
  purpose: CodePurpose,
  now: Date,
): Promise<CodeSent> {
  const kind = contactKind(contact);
  if (!kind) throw new Error('Not an email or phone number');
  const challengeId = crypto.randomUUID();
  pendingCodes.set(challengeId, {
    contact: normaliseContact(contact),
    purpose,
    challenge: newChallenge(MOCK_CODE, now),
    verified: false,
  });
  return { challengeId, sentTo: kind };
}

/** Sends a fresh code for the same contact, with a full set of tries. Not while locked. */
export async function resendCode(challengeId: string, now: Date): Promise<CodeSent | null> {
  const pending = pendingCodes.get(challengeId);
  if (!pending) return null;
  const locked = pending.challenge.lockedUntil && now < new Date(pending.challenge.lockedUntil);
  if (locked) return null;
  pending.challenge = newChallenge(MOCK_CODE, now);
  return { challengeId, sentTo: contactKind(pending.contact) ?? 'email' };
}

export async function verifyCode(challengeId: string, code: string, now: Date): Promise<CodeCheck> {
  const pending = pendingCodes.get(challengeId);
  if (!pending) return { ok: false, error: 'expired' };
  const { result, challenge } = checkCode(pending.challenge, code, now);
  pending.challenge = challenge;
  if (result.ok) pending.verified = true;
  return result;
}

/** Whether a checked code signs her in: sign up and sign in do, a password reset does not. */
export function codeSignsIn(challengeId: string): boolean {
  const pending = pendingCodes.get(challengeId);
  return !!pending?.verified && pending.purpose !== 'reset';
}

export type SignUpResult = { ok: true; code: CodeSent } | { ok: false; errors: SignUpErrors };

/** Checks the form and sends a code. The account is created once the code is confirmed. */
export async function startSignUp(input: SignUpInput, now: Date): Promise<SignUpResult> {
  const errors = validateSignUp(input);
  if (!errors.contact && accountExists(input.contact)) errors.contact = 'taken';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, code: await sendCode(input.contact, 'signUp', now) };
}

export type SignInResult = { ok: true } | { ok: false; error: 'wrong' };

/** Same answer for an unknown contact and a wrong password, so accounts cannot be probed. */
export async function signInWithPassword(contact: string, password: string): Promise<SignInResult> {
  const expected = samplePasswords[normaliseContact(contact)];
  return expected !== undefined && expected === password
    ? { ok: true }
    : { ok: false, error: 'wrong' };
}

export type ResetResult = { ok: true } | { ok: false; error: 'tooShort' | 'notVerified' };

export async function resetPassword(challengeId: string, password: string): Promise<ResetResult> {
  const pending = pendingCodes.get(challengeId);
  if (!pending?.verified || pending.purpose !== 'reset') return { ok: false, error: 'notVerified' };
  if (password.length < PASSWORD_MIN_LENGTH) return { ok: false, error: 'tooShort' };
  samplePasswords[pending.contact] = password;
  pendingCodes.delete(challengeId);
  return { ok: true };
}
