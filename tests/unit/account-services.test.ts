import { describe, expect, it } from 'vitest';
import { MAX_CODE_TRIES } from '@/lib/account-rules';
import { MOCK_CODE } from '@/lib/mock-mode';
import {
  resetPassword,
  sendCode,
  signInWithPassword,
  startSignUp,
  verifyCode,
} from '@/server/services/auth';
import { getPublicProfile, updateProfile } from '@/server/services/members';
import { submitIdPhoto, submitSelfie } from '@/server/services/verification';

const now = new Date('2026-12-15T10:00:00Z');
const photo = (fileName: string) => ({ fileName, size: 200_000, type: 'image/jpeg' });

describe('auth service', () => {
  it('refuses an email that already has an account', async () => {
    const result = await startSignUp(
      { contact: 'Layla@Example.com', password: 'long-enough-pw', displayName: 'Amina' },
      now,
    );
    expect(result).toEqual({ ok: false, errors: { contact: 'taken' } });
  });

  it('sends a code for a new account and accepts it', async () => {
    const result = await startSignUp(
      { contact: '+90 555 111 22 33', password: 'long-enough-pw', displayName: 'Amina' },
      now,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.code.sentTo).toBe('phone');
    expect(await verifyCode(result.code.challengeId, '000000', now)).toEqual({
      ok: false,
      error: 'wrong',
      triesLeft: MAX_CODE_TRIES - 1,
    });
    expect(await verifyCode(result.code.challengeId, MOCK_CODE, now)).toEqual({ ok: true });
  });

  it('gives the same answer for an unknown account and a wrong password', async () => {
    expect(await signInWithPassword('layla@example.com', 'salam-istanbul')).toEqual({ ok: true });
    expect(await signInWithPassword('layla@example.com', 'nope')).toEqual({
      ok: false,
      error: 'wrong',
    });
    expect(await signInWithPassword('nobody@example.com', 'salam-istanbul')).toEqual({
      ok: false,
      error: 'wrong',
    });
  });

  it('resets a password only after the code is confirmed', async () => {
    const sent = await sendCode('layla@example.com', 'reset', now);
    expect(await resetPassword(sent.challengeId, 'a-new-password')).toEqual({
      ok: false,
      error: 'notVerified',
    });
    await verifyCode(sent.challengeId, MOCK_CODE, now);
    expect(await resetPassword(sent.challengeId, 'short')).toEqual({
      ok: false,
      error: 'tooShort',
    });
    expect(await resetPassword(sent.challengeId, 'a-new-password')).toEqual({ ok: true });
    expect(await signInWithPassword('layla@example.com', 'a-new-password')).toEqual({ ok: true });
  });
});

describe('verification service', () => {
  it('refuses files that are not photos or are too large', async () => {
    expect(await submitIdPhoto({ fileName: 'id.pdf', size: 100, type: 'application/pdf' })).toEqual(
      { ok: false, error: 'notImage' },
    );
    expect(
      await submitIdPhoto({ fileName: 'id.jpg', size: 20 * 1024 * 1024, type: 'image/jpeg' }),
    ).toEqual({ ok: false, error: 'tooLarge' });
  });

  it.each([
    ['passport.jpg', { status: 'verified', checkedOn: '2026-12-15' }],
    ['passport-unsure.jpg', { status: 'pending' }],
    ['passport-expired.jpg', { status: 'rejected', reason: 'expired' }],
  ])('%s gives %o', async (fileName, outcome) => {
    const id = await submitIdPhoto(photo(fileName));
    expect(id.ok).toBe(true);
    if (!id.ok) return;
    expect(await submitSelfie(id.checkId, photo('selfie.jpg'), now)).toEqual(outcome);
  });

  it('cannot read a blurred photo', async () => {
    expect(await submitIdPhoto(photo('ID-blur.jpg'))).toEqual({ ok: false, error: 'unreadable' });
  });
});

describe('members service', () => {
  it('never shows contact or date of birth on a public profile', async () => {
    const profile = await getPublicProfile('member-layla', now);
    expect(profile).not.toBeNull();
    expect(profile).not.toHaveProperty('contact');
    expect(profile).not.toHaveProperty('birthDate');
    expect(profile?.ageRange).toBe('18to24');
  });

  it('saves a valid profile and refuses an invalid one', async () => {
    const update = {
      displayName: 'Zeynep',
      bio: 'I love tea.',
      birthDate: '1995-03-01',
      city: 'Istanbul',
      languages: ['Turkish'],
    };
    expect(
      await updateProfile('member-zeynep', { ...update, birthDate: '2015-01-01' }, now),
    ).toEqual({ ok: false, errors: { birthDate: 'tooYoung' } });
    expect(await updateProfile('member-zeynep', update, now)).toEqual({ ok: true });
    expect((await getPublicProfile('member-zeynep', now))?.bio).toBe('I love tea.');
  });
});
