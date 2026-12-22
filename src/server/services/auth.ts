import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import {
  checkCode,
  contactKind,
  newChallenge,
  normaliseContact,
  PASSWORD_MIN_LENGTH,
  rolesFor,
  validateSignUp,
  type CodeCheck,
  type ContactKind,
  type JoinChoice,
  type SignUpErrors,
  type SignUpInput,
} from '@/lib/account-rules';
import {
  CODE_WINDOW_MINUTES,
  MAX_CODES_PER_WINDOW,
  MAX_PASSWORD_FAILURES,
  PASSWORD_WINDOW_MINUTES,
  pausedUntil,
} from '@/lib/sign-in-limits';
import { deliverCode, newCode } from '../auth/deliver';
import { getDb } from '../db/client';
import {
  accountDecisions,
  accounts,
  blockedContacts,
  profiles,
  sessions,
  signInCodes,
  signInFailures,
  userRoles,
  users,
} from '../db/schema';
import { memberStore } from '../store/members';

/**
 * Accounts and one-time codes (D-5). A code proves she owns the email or phone number:
 * an account is only created once its code is confirmed, and a password is only changed
 * with a confirmed code. Answers never tell whether an account exists. Sessions are
 * Better Auth's (src/server/auth); the actions start one with the id returned here.
 */

type CodePurpose = 'signUp' | 'signIn' | 'reset' | 'deleteAccount';

/** Better Auth's provider id for an account with a password. */
const CREDENTIAL = 'credential';

const db = getDb;

/** The blocked list keeps a keyed hash, so it cannot be read back as emails and numbers. */
function blockHash(contact: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error('BETTER_AUTH_SECRET is not set.');
  return createHmac('sha256', secret)
    .update(`blocked:${normaliseContact(contact)}`)
    .digest('hex');
}

/** Whether a banned member used this contact, and it may not sign up again. */
async function contactBlocked(contact: string): Promise<boolean> {
  const [row] = await db()
    .select({ hash: blockedContacts.hash })
    .from(blockedContacts)
    .where(eq(blockedContacts.hash, blockHash(contact)));
  return !!row;
}

const hashCode = (code: string) => createHash('sha256').update(code).digest('hex');

export interface CodeSent {
  challengeId: string;
  sentTo: ContactKind;
}

interface SignUpDraft {
  name: string;
  passwordHash: string;
}

/**
 * Sends a code. For signing in and resetting, a code is "sent" even when no account uses
 * the contact (nothing goes out, and no code can match), so no one can find out who has
 * an account. Too many codes, or a contact locked by wrong codes, gives a challenge that
 * is already locked, so the code form says when to try again.
 */
export async function sendCode(
  contact: string,
  purpose: CodePurpose,
  now: Date,
  signUp?: SignUpDraft,
): Promise<CodeSent> {
  const kind = contactKind(contact);
  if (!kind) throw new Error('Not an email or phone number');
  const normal = normaliseContact(contact);
  const lockedUntil = await codesPausedUntil(normal, now);
  const exists = purpose === 'signUp' || !!(await memberStore().findByContact(normal));
  const code = newCode();
  const challenge = newChallenge(code, now);
  const [row] = await db()
    .insert(signInCodes)
    .values({
      contact: normal,
      purpose,
      // No account: a hash no code can match.
      codeHash: exists ? hashCode(code) : `none:${crypto.randomUUID()}`,
      expiresAt: new Date(challenge.expiresAt),
      triesLeft: challenge.triesLeft,
      lockedUntil,
      signUpName: signUp?.name,
      signUpPasswordHash: signUp?.passwordHash,
    })
    .returning({ id: signInCodes.id });
  if (exists && !lockedUntil) await deliverCode(normal, kind, code, purpose);
  return { challengeId: row.id, sentTo: kind };
}

/** A contact is paused while one of its codes is locked, or after too many codes. */
async function codesPausedUntil(contact: string, now: Date): Promise<Date | null> {
  const recent = await db()
    .select({ createdAt: signInCodes.createdAt, lockedUntil: signInCodes.lockedUntil })
    .from(signInCodes)
    .where(
      and(
        eq(signInCodes.contact, contact),
        gt(signInCodes.createdAt, new Date(now.getTime() - CODE_WINDOW_MINUTES * 60_000)),
      ),
    );
  const locks = recent
    .map((r) => r.lockedUntil)
    .filter((at): at is Date => !!at && at > now)
    .sort((a, b) => b.getTime() - a.getTime());
  const flood = pausedUntil(
    recent.map((r) => r.createdAt),
    MAX_CODES_PER_WINDOW,
    CODE_WINDOW_MINUTES,
    now,
  );
  return (
    [locks[0], flood].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ??
    null
  );
}

async function findChallenge(challengeId: string) {
  if (!/^[0-9a-f-]{36}$/.test(challengeId)) return undefined;
  const [row] = await db().select().from(signInCodes).where(eq(signInCodes.id, challengeId));
  return row;
}

/** A fresh code for the same contact and purpose, with a full set of tries. Not while paused. */
export async function resendCode(challengeId: string, now: Date): Promise<CodeSent | null> {
  const old = await findChallenge(challengeId);
  if (!old || old.usedAt) return null;
  if (await codesPausedUntil(old.contact, now)) return null;
  const sent = await sendCode(old.contact, old.purpose, now, undefined);
  // The new code carries what she typed at sign up, and the roles she chose.
  await db()
    .update(signInCodes)
    .set({
      signUpName: old.signUpName,
      signUpPasswordHash: old.signUpPasswordHash,
      signUpRoles: old.signUpRoles,
    })
    .where(eq(signInCodes.id, sent.challengeId));
  await db().update(signInCodes).set({ usedAt: now }).where(eq(signInCodes.id, challengeId));
  return sent;
}

export async function verifyCode(challengeId: string, code: string, now: Date): Promise<CodeCheck> {
  const row = await findChallenge(challengeId);
  if (!row || row.usedAt) return { ok: false, error: 'expired' };
  const { result, challenge } = checkCode(
    {
      code: row.codeHash,
      expiresAt: row.expiresAt.toISOString(),
      triesLeft: row.triesLeft,
      lockedUntil: row.lockedUntil?.toISOString(),
    },
    code,
    now,
    hashCode,
  );
  await db()
    .update(signInCodes)
    .set({
      triesLeft: challenge.triesLeft,
      lockedUntil: challenge.lockedUntil ? new Date(challenge.lockedUntil) : null,
      ...(result.ok && { confirmedAt: now }),
    })
    .where(eq(signInCodes.id, challengeId));
  return result;
}

/**
 * Checks a code sent to confirm something she asked for while signed in (deleting her
 * account). Only a code of that purpose, sent to her own contact, counts; it is then used up.
 */
export async function confirmOwnCode(
  challengeId: string,
  contact: string,
  purpose: Extract<CodePurpose, 'deleteAccount'>,
  code: string,
  now: Date,
): Promise<CodeCheck> {
  const row = await findChallenge(challengeId);
  if (!row || row.purpose !== purpose || row.contact !== normaliseContact(contact)) {
    return { ok: false, error: 'expired' };
  }
  const result = await verifyCode(challengeId, code, now);
  if (!result.ok) return result;
  const used = await db()
    .update(signInCodes)
    .set({ usedAt: now })
    .where(and(eq(signInCodes.id, challengeId), isNull(signInCodes.usedAt)))
    .returning({ id: signInCodes.id });
  return used.length > 0 ? result : { ok: false, error: 'expired' };
}

/** Sign up, step 2: the roles she chose wait with the code until the account is made. */
export async function chooseRoles(challengeId: string, choice: JoinChoice): Promise<boolean> {
  const row = await findChallenge(challengeId);
  if (!row || row.purpose !== 'signUp' || row.usedAt) return false;
  await db()
    .update(signInCodes)
    .set({ signUpRoles: rolesFor(choice) })
    .where(eq(signInCodes.id, challengeId));
  return true;
}

/**
 * After a confirmed code: the account to sign in to, or null. Sign up creates the account
 * now; sign in finds it. A reset signs in to nothing (she sets a password first). The
 * code is then used up.
 */
export async function accountForCode(challengeId: string, now: Date): Promise<string | null> {
  const row = await findChallenge(challengeId);
  // A reset signs in to nothing, and a code to delete an account never signs anyone in.
  if (!row?.confirmedAt || row.usedAt || row.purpose === 'reset' || row.purpose === 'deleteAccount')
    return null;
  const used = await db()
    .update(signInCodes)
    .set({ usedAt: now })
    .where(and(eq(signInCodes.id, challengeId), isNull(signInCodes.usedAt)))
    .returning({ id: signInCodes.id });
  if (used.length === 0) return null;
  if (row.purpose === 'signIn') return (await memberStore().findByContact(row.contact))?.id ?? null;
  return createAccount(row, now);
}

async function createAccount(
  row: typeof signInCodes.$inferSelect,
  now: Date,
): Promise<string | null> {
  // Someone else finished signing up with this contact first.
  if (await memberStore().findByContact(row.contact)) return null;
  if (await contactBlocked(row.contact)) return null;
  const email = contactKind(row.contact) === 'email';
  return db().transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        name: row.signUpName ?? '',
        ...(email
          ? { email: row.contact, emailVerified: true }
          : { phone: row.contact, phoneVerified: true }),
        createdAt: now,
      })
      .returning({ id: users.id });
    await tx
      .insert(profiles)
      .values({ userId: user.id, firstName: row.signUpName ?? '', city: '' });
    const roles = row.signUpRoles?.length ? row.signUpRoles : rolesFor('travel');
    await tx.insert(userRoles).values(roles.map((role) => ({ userId: user.id, role })));
    if (row.signUpPasswordHash) {
      await tx.insert(accounts).values({
        userId: user.id,
        accountId: user.id,
        providerId: CREDENTIAL,
        password: row.signUpPasswordHash,
      });
    }
    return user.id;
  });
}

export type SignUpResult = { ok: true; code: CodeSent } | { ok: false; errors: SignUpErrors };

/** Checks the form and sends a code. The account is created once the code is confirmed. */
export async function startSignUp(input: SignUpInput, now: Date): Promise<SignUpResult> {
  const errors = validateSignUp(input);
  // A blocked contact gets the same answer as one in use: it does not say someone was banned.
  if (
    !errors.contact &&
    ((await memberStore().findByContact(input.contact)) || (await contactBlocked(input.contact)))
  ) {
    errors.contact = 'taken';
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const draft = {
    name: input.displayName.trim(),
    passwordHash: await hashPassword(input.password),
  };
  return { ok: true, code: await sendCode(input.contact, 'signUp', now, draft) };
}

/** Sign up, step 4: she agreed to the community guidelines. */
export async function agreeToGuidelines(userId: string, now: Date): Promise<void> {
  await db().update(users).set({ guidelinesAgreedAt: now }).where(eq(users.id, userId));
}

export type SignInResult =
  | { ok: true; userId: string }
  | { ok: false; error: 'wrong' }
  | { ok: false; error: 'paused'; until: string };

/**
 * Same answer for an unknown contact and a wrong password, so accounts cannot be probed.
 * After 10 wrong passwords in 15 minutes, password sign-in pauses for that contact; a
 * one-time code still works.
 */
export async function signInWithPassword(
  contact: string,
  password: string,
  now: Date,
): Promise<SignInResult> {
  if (!contactKind(contact)) return { ok: false, error: 'wrong' };
  const normal = normaliseContact(contact);
  const failures = await db()
    .select({ at: signInFailures.at })
    .from(signInFailures)
    .where(
      and(
        eq(signInFailures.contact, normal),
        gt(signInFailures.at, new Date(now.getTime() - PASSWORD_WINDOW_MINUTES * 60_000)),
      ),
    );
  const until = pausedUntil(
    failures.map((f) => f.at),
    MAX_PASSWORD_FAILURES,
    PASSWORD_WINDOW_MINUTES,
    now,
  );
  if (until) return { ok: false, error: 'paused', until: until.toISOString() };

  const member = await memberStore().findByContact(normal);
  const [credential] = member
    ? await db()
        .select({ password: accounts.password })
        .from(accounts)
        .where(and(eq(accounts.userId, member.id), eq(accounts.providerId, CREDENTIAL)))
    : [];
  // Hash even when there is no account, so the answer takes as long either way.
  const hash = credential?.password ?? (await dummyHash());
  const right = await verifyPassword({ hash, password });
  if (member && credential?.password && right) {
    await db().delete(signInFailures).where(eq(signInFailures.contact, normal));
    return { ok: true, userId: member.id };
  }
  await db().insert(signInFailures).values({ contact: normal, at: now });
  return { ok: false, error: 'wrong' };
}

let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= hashPassword(crypto.randomUUID()));

export type ResetResult = { ok: true } | { ok: false; error: 'tooShort' | 'notVerified' };

/** A new password, with a confirmed reset code. Every session ends: she signs in again. */
export async function resetPassword(
  challengeId: string,
  password: string,
  now: Date,
): Promise<ResetResult> {
  const row = await findChallenge(challengeId);
  if (!row?.confirmedAt || row.usedAt || row.purpose !== 'reset') {
    return { ok: false, error: 'notVerified' };
  }
  if (password.length < PASSWORD_MIN_LENGTH) return { ok: false, error: 'tooShort' };
  const member = await memberStore().findByContact(row.contact);
  if (!member) return { ok: false, error: 'notVerified' };
  const hash = await hashPassword(password);
  await db().transaction(async (tx) => {
    await tx.update(signInCodes).set({ usedAt: now }).where(eq(signInCodes.id, challengeId));
    const changed = await tx
      .update(accounts)
      .set({ password: hash })
      .where(and(eq(accounts.userId, member.id), eq(accounts.providerId, CREDENTIAL)))
      .returning({ id: accounts.id });
    if (changed.length === 0) {
      await tx.insert(accounts).values({
        userId: member.id,
        accountId: member.id,
        providerId: CREDENTIAL,
        password: hash,
      });
    }
    await tx.delete(sessions).where(eq(sessions.userId, member.id));
    await tx.delete(signInFailures).where(eq(signInFailures.contact, row.contact));
  });
  return { ok: true };
}

/** Signs her out on every device: a moderator's hold or ban, or "sign out everywhere". */
export async function endSessions(userId: string): Promise<void> {
  await db().delete(sessions).where(eq(sessions.userId, userId));
}

/**
 * Her account is deleted: no sessions, no password, and her email or phone number is
 * free to sign up again, unless she was banned with "block her email and phone" ticked.
 * What the law asks us to keep stays (plan 4.2).
 */
export async function forgetSignIn(userId: string): Promise<void> {
  await db().transaction(async (tx) => {
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.delete(accounts).where(eq(accounts.userId, userId));
    const [ban] = await tx
      .select({ block: accountDecisions.blockIdentity })
      .from(accountDecisions)
      .where(and(eq(accountDecisions.memberId, userId), eq(accountDecisions.kind, 'ban')));
    if (ban?.block) {
      const [user] = await tx
        .select({ email: users.email, phone: users.phone })
        .from(users)
        .where(eq(users.id, userId));
      const hashes = [user?.email, user?.phone].flatMap((c) => (c ? [{ hash: blockHash(c) }] : []));
      if (hashes.length > 0) await tx.insert(blockedContacts).values(hashes).onConflictDoNothing();
    }
    await tx.update(users).set({ email: null, phone: null }).where(eq(users.id, userId));
  });
}
