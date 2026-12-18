import 'server-only';
import { and, eq } from 'drizzle-orm';
import { LOCK_MINUTES, MAX_CODE_TRIES } from '@/lib/account-rules';
import { matchTotp, newTotpSecret } from '@/lib/totp';
import { seal as sealWith, unseal } from '../auth/secret-box';
import { getDb } from '../db/client';
import { sessionChecks, sessions, staffSecondSteps } from '../db/schema';

/**
 * The staff second step (section 2.2, Phase 9): after her password or code, a staff
 * member types a code from her authenticator app before the console opens. The first
 * time, she adds Maskan to the app with the key shown. Each session needs it once.
 */

const db = getDb;

/** The key is stored encrypted with the server's secret (secret-box.ts). */
function serverSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error('BETTER_AUTH_SECRET is not set.');
  return secret;
}
const seal = (plain: string) => sealWith(plain, serverSecret());
const open = (sealed: string) => unseal(sealed, serverSecret());

export type SecondStep = { kind: 'setup'; secret: string } | { kind: 'code' };

/**
 * What she sees: a key to add to her app (kept until she confirms a first code, so a
 * reload shows the same one), or the code field.
 */
export async function secondStepFor(userId: string): Promise<SecondStep> {
  const [row] = await db()
    .select()
    .from(staffSecondSteps)
    .where(eq(staffSecondSteps.userId, userId));
  if (row?.confirmedAt) return { kind: 'code' };
  if (row) return { kind: 'setup', secret: open(row.secret) };
  const secret = newTotpSecret();
  await db()
    .insert(staffSecondSteps)
    .values({ userId, secret: seal(secret) })
    .onConflictDoNothing();
  // Two tabs at once: whichever key was saved first is the one.
  return secondStepFor(userId);
}

export type SecondStepCheck =
  | { ok: true }
  | { ok: false; error: 'wrong'; triesLeft: number }
  | { ok: false; error: 'locked'; lockedUntil: string };

/** Checks her code; the right one marks this session as done. 5 wrong in a row lock it. */
export async function checkSecondStep(
  userId: string,
  sessionId: string,
  code: string,
  now: Date,
): Promise<SecondStepCheck> {
  const [row] = await db()
    .select()
    .from(staffSecondSteps)
    .where(eq(staffSecondSteps.userId, userId));
  if (!row) return { ok: false, error: 'wrong', triesLeft: MAX_CODE_TRIES };
  if (row.lockedUntil && row.lockedUntil > now) {
    return { ok: false, error: 'locked', lockedUntil: row.lockedUntil.toISOString() };
  }
  const step = matchTotp(open(row.secret), code, now, row.usedStep ?? null);
  if (step === null) {
    const failures = row.failures + 1;
    const locked = failures >= MAX_CODE_TRIES;
    const lockedUntil = locked ? new Date(now.getTime() + LOCK_MINUTES * 60_000) : null;
    await db()
      .update(staffSecondSteps)
      .set({ failures: locked ? 0 : failures, lockedUntil })
      .where(eq(staffSecondSteps.userId, userId));
    return lockedUntil
      ? { ok: false, error: 'locked', lockedUntil: lockedUntil.toISOString() }
      : { ok: false, error: 'wrong', triesLeft: MAX_CODE_TRIES - failures };
  }
  await db()
    .update(staffSecondSteps)
    .set({ usedStep: step, failures: 0, lockedUntil: null, confirmedAt: row.confirmedAt ?? now })
    .where(eq(staffSecondSteps.userId, userId));
  await db().insert(sessionChecks).values({ sessionId, at: now }).onConflictDoNothing();
  return { ok: true };
}

/** True once this session's second step is done. */
export async function sessionChecked(sessionId: string): Promise<boolean> {
  const [row] = await db()
    .select({ id: sessionChecks.sessionId })
    .from(sessionChecks)
    .where(eq(sessionChecks.sessionId, sessionId));
  return !!row;
}

/** Ends one session: a staff session past its 12 hours. */
export async function endSession(userId: string, sessionId: string): Promise<void> {
  await db()
    .delete(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
}
