import { describe, expect, it } from 'vitest';
// Sign up, sign in and codes need the database: tests/db/auth.test.ts.
import { getPublicProfile, updateProfile } from '@/server/services/members';

const now = new Date('2026-12-15T10:00:00Z');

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
