import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MAX_CODE_TRIES } from '@/lib/account-rules';
import { MAX_CODES_PER_WINDOW, MAX_PASSWORD_FAILURES } from '@/lib/sign-in-limits';
import { resetDb } from '@/server/db/connect';
import * as t from '@/server/db/schema';
import { seed } from '@/server/db/seed';
import {
  accountForCode,
  chooseRoles,
  confirmOwnCode,
  endSessions,
  forgetSignIn,
  resendCode,
  resetPassword,
  sendCode,
  signInWithPassword,
  startSignUp,
  verifyCode,
} from '@/server/services/auth';
import { adminStore } from '@/server/store/admin';
import { memberStore } from '@/server/store/members';
import { openTestDb, TEST_CODE } from './support';

const { db, pool } = openTestDb();
const now = new Date();
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

beforeAll(async () => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('sign up', () => {
  it('creates the account only once the code is confirmed, with her roles and password', async () => {
    const started = await startSignUp(
      { contact: '+90 555 111 22 33', password: 'long-enough-pw', displayName: 'Amina' },
      now,
    );
    if (!started.ok) throw new Error('sign up refused');
    expect(started.code.sentTo).toBe('phone');
    const id = started.code.challengeId;
    expect(await memberStore().findByContact('+905551112233')).toBeUndefined();

    expect(await chooseRoles(id, 'both')).toBe(true);
    expect(await verifyCode(id, '000000', now)).toEqual({
      ok: false,
      error: 'wrong',
      triesLeft: MAX_CODE_TRIES - 1,
    });
    expect(await verifyCode(id, TEST_CODE, now)).toEqual({ ok: true });

    const userId = await accountForCode(id, now);
    expect(userId).toBeTruthy();
    const amina = await memberStore().get(userId!);
    expect(amina).toMatchObject({
      firstName: 'Amina',
      contact: '+905551112233',
      roles: ['traveler', 'host'],
      tier: 'pending',
      verification: 'none',
    });
    // The code is used up: it cannot make or open the account again.
    expect(await accountForCode(id, now)).toBeNull();
    expect(await signInWithPassword('+90 555 111 22 33', 'long-enough-pw', now)).toEqual({
      ok: true,
      userId,
    });
  });

  it('refuses an email that already has an account, whatever its capitals', async () => {
    expect(
      await startSignUp(
        { contact: 'Layla@Maskan.com', password: 'long-enough-pw', displayName: 'Amina' },
        now,
      ),
    ).toEqual({ ok: false, errors: { contact: 'taken' } });
  });

  it('never keeps the password as typed', async () => {
    const [row] = await db.select().from(t.signInCodes).limit(1);
    expect(row.signUpPasswordHash).not.toContain('long-enough-pw');
    expect(row.codeHash).not.toBe(TEST_CODE);
  });
});

describe('sign in', () => {
  it('gives the same answer for an unknown account and a wrong password', async () => {
    expect(await signInWithPassword('layla@maskan.com', 'salam-istanbul', now)).toMatchObject({
      ok: true,
      userId: 'member-layla',
    });
    expect(await signInWithPassword('layla@maskan.com', 'nope', now)).toEqual({
      ok: false,
      error: 'wrong',
    });
    expect(await signInWithPassword('nobody@maskan.com', 'salam-istanbul', now)).toEqual({
      ok: false,
      error: 'wrong',
    });
  });

  it('pauses password sign-in after too many wrong passwords', async () => {
    for (let i = 0; i < MAX_PASSWORD_FAILURES; i++) {
      await signInWithPassword('hatice@maskan.com', `wrong-${i}`, now);
    }
    expect(await signInWithPassword('hatice@maskan.com', 'anything', now)).toMatchObject({
      ok: false,
      error: 'paused',
    });
    // Fifteen minutes on, she may try again.
    expect(await signInWithPassword('hatice@maskan.com', 'anything', later(16))).toEqual({
      ok: false,
      error: 'wrong',
    });
  });

  it('signs in with a code, which works only once', async () => {
    const sent = await sendCode('maryam@maskan.com', 'signIn', now);
    expect(await verifyCode(sent.challengeId, TEST_CODE, now)).toEqual({ ok: true });
    expect(await accountForCode(sent.challengeId, now)).toBe('member-maryam');
    expect(await verifyCode(sent.challengeId, TEST_CODE, now)).toEqual({
      ok: false,
      error: 'expired',
    });
  });

  it('sends nothing to a contact without an account, and no code can open it', async () => {
    const sent = await sendCode('stranger@example.com', 'signIn', now);
    expect(sent.sentTo).toBe('email');
    expect(await verifyCode(sent.challengeId, TEST_CODE, now)).toMatchObject({
      ok: false,
      error: 'wrong',
    });
  });

  it('pauses codes for a contact that asked for too many', async () => {
    let last;
    for (let i = 0; i <= MAX_CODES_PER_WINDOW; i++)
      last = await sendCode('sena@maskan.com', 'signIn', now);
    expect(await verifyCode(last!.challengeId, TEST_CODE, now)).toMatchObject({
      ok: false,
      error: 'locked',
    });
    expect(await resendCode(last!.challengeId, now)).toBeNull();
  });
});

describe('forgotten password', () => {
  it('changes the password only with a confirmed code, and signs her out everywhere', async () => {
    await db.insert(t.sessions).values({
      token: 'old-session',
      userId: 'member-zeynep',
      expiresAt: later(60),
    });
    const sent = await sendCode('+905550000001', 'reset', now);
    expect(await resetPassword(sent.challengeId, 'a-new-password', now)).toEqual({
      ok: false,
      error: 'notVerified',
    });
    await verifyCode(sent.challengeId, TEST_CODE, now);
    expect(await accountForCode(sent.challengeId, now)).toBeNull();
    expect(await resetPassword(sent.challengeId, 'short', now)).toEqual({
      ok: false,
      error: 'tooShort',
    });
    expect(await resetPassword(sent.challengeId, 'a-new-password', now)).toEqual({ ok: true });
    expect(await signInWithPassword('+905550000001', 'a-new-password', now)).toMatchObject({
      ok: true,
    });
    expect(
      await db.select().from(t.sessions).where(eq(t.sessions.userId, 'member-zeynep')),
    ).toEqual([]);
  });
});

describe('closing sign-in', () => {
  it('ends every session of an account', async () => {
    await db.insert(t.sessions).values({ token: 'a', userId: 'member-noor', expiresAt: later(60) });
    await db.insert(t.sessions).values({ token: 'b', userId: 'member-noor', expiresAt: later(60) });
    await endSessions('member-noor');
    expect(await db.select().from(t.sessions).where(eq(t.sessions.userId, 'member-noor'))).toEqual(
      [],
    );
  });

  it('a deleted account cannot sign in, and her email is free to sign up again', async () => {
    await memberStore().update('member-sena', { deletedAt: now.toISOString() });
    await forgetSignIn('member-sena');
    expect(await signInWithPassword('sena@maskan.com', 'maskan-both', later(120))).toEqual({
      ok: false,
      error: 'wrong',
    });
    const again = await startSignUp(
      { contact: 'sena@maskan.com', password: 'long-enough-pw', displayName: 'Sena' },
      later(120),
    );
    expect(again.ok).toBe(true);
  });
});

describe('a banned member who deletes her account', () => {
  const ban = (blockIdentity: boolean) => ({
    end: [],
    set: {
      kind: 'ban' as const,
      decision: {
        by: 'staff-admin',
        at: now.toISOString(),
        reason: 'fraud' as const,
        blockIdentity,
      },
    },
  });
  const signUpAgain = (contact: string) =>
    startSignUp({ contact, password: 'long-enough-pw', displayName: 'Again' }, later(240));

  it('cannot sign up again with a blocked contact; only a hash of it is kept', async () => {
    const { contact } = (await memberStore().get('member-maryam'))!;
    await adminStore().changeStanding('member-maryam', 'banned', ban(true));
    await memberStore().update('member-maryam', { deletedAt: now.toISOString() });
    await forgetSignIn('member-maryam');
    // The same answer as a contact in use, so it does not say someone was banned.
    expect(await signUpAgain(contact)).toEqual({ ok: false, errors: { contact: 'taken' } });
    expect(await signUpAgain(contact.toUpperCase())).toMatchObject({ ok: false });
    const kept = await db.select().from(t.blockedContacts);
    expect(kept).toHaveLength(1);
    expect(kept[0].hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('can when the box was not ticked', async () => {
    const { contact } = (await memberStore().get('member-aisha'))!;
    await adminStore().changeStanding('member-aisha', 'banned', ban(false));
    await memberStore().update('member-aisha', { deletedAt: now.toISOString() });
    await forgetSignIn('member-aisha');
    expect((await signUpAgain(contact)).ok).toBe(true);
  });
});

describe('a code to delete her account', () => {
  it('counts only for her own contact and that purpose, once, and never signs anyone in', async () => {
    const noor = (await memberStore().get('member-noor'))!;
    const sent = await sendCode(noor.contact, 'deleteAccount', now);
    // Someone else's contact, or a sign-in code, does not confirm a delete.
    expect(
      await confirmOwnCode(sent.challengeId, 'maryam@maskan.com', 'deleteAccount', TEST_CODE, now),
    ).toEqual({ ok: false, error: 'expired' });
    const signIn = await sendCode(noor.contact, 'signIn', now);
    expect(
      await confirmOwnCode(signIn.challengeId, noor.contact, 'deleteAccount', TEST_CODE, now),
    ).toEqual({ ok: false, error: 'expired' });

    expect(
      await confirmOwnCode(sent.challengeId, noor.contact, 'deleteAccount', '000000', now),
    ).toMatchObject({ ok: false, error: 'wrong' });
    expect(
      await confirmOwnCode(sent.challengeId, noor.contact, 'deleteAccount', TEST_CODE, now),
    ).toEqual({ ok: true });
    expect(
      await confirmOwnCode(sent.challengeId, noor.contact, 'deleteAccount', TEST_CODE, now),
    ).toEqual({ ok: false, error: 'expired' });

    // Confirmed through the sign-in form instead, it opens no session.
    const other = await sendCode(noor.contact, 'deleteAccount', now);
    expect(await verifyCode(other.challengeId, TEST_CODE, now)).toEqual({ ok: true });
    expect(await accountForCode(other.challengeId, now)).toBeNull();
  });
});
