import { describe, expect, it } from 'vitest';
// Sign up, sign in and codes need the database: tests/db/auth.test.ts.
import { getPublicProfile, updateProfile } from '@/server/services/members';
import { submitIdPhoto, submitSelfie } from '@/server/services/verification';

const now = new Date('2026-12-15T10:00:00Z');
const photo = (fileName: string) => ({ fileName, size: 200_000, type: 'image/jpeg' });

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
