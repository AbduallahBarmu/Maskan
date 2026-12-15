import { describe, expect, it } from 'vitest';
import {
  checkCode,
  contactKind,
  MAX_CODE_TRIES,
  newChallenge,
  normaliseContact,
  rolesFor,
  validateSignUp,
} from '@/lib/account-rules';

const now = new Date('2027-01-01T10:00:00Z');
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

describe('contacts', () => {
  it('tells an email from a phone number', () => {
    expect(contactKind('layla@example.com')).toBe('email');
    expect(contactKind('+90 555 123 45 67')).toBe('phone');
    expect(contactKind('0555-123-4567')).toBe('phone');
    expect(contactKind('layla')).toBeNull();
    expect(contactKind('12345')).toBeNull();
  });

  it('writes the same contact one way', () => {
    expect(normaliseContact(' Layla@Example.com ')).toBe('layla@example.com');
    expect(normaliseContact('+90 (555) 123-45-67')).toBe('+905551234567');
  });
});

describe('validateSignUp', () => {
  it('accepts a complete form', () => {
    expect(
      validateSignUp({ contact: 'a@b.co', password: 'ten chars!', displayName: 'Layla' }),
    ).toEqual({});
  });

  it('names every problem', () => {
    expect(validateSignUp({ contact: '', password: 'short', displayName: ' ' })).toEqual({
      contact: 'required',
      password: 'tooShort',
      displayName: 'required',
    });
    expect(
      validateSignUp({ contact: 'nope', password: '0123456789', displayName: 'L' }).contact,
    ).toBe('invalid');
  });
});

describe('rolesFor', () => {
  it('maps the join choice to roles', () => {
    expect(rolesFor('travel')).toEqual(['traveler']);
    expect(rolesFor('both')).toEqual(['traveler', 'host']);
  });
});

describe('checkCode', () => {
  const challenge = newChallenge('123456', now);

  it('accepts the right code, with spaces', () => {
    expect(checkCode(challenge, '123 456', minutes(1)).result).toEqual({ ok: true });
  });

  it('does not use a try for a typo in the format', () => {
    const { result, challenge: after } = checkCode(challenge, '12345', minutes(1));
    expect(result).toEqual({ ok: false, error: 'format' });
    expect(after.triesLeft).toBe(MAX_CODE_TRIES);
  });

  it('counts down tries on wrong codes', () => {
    const { result, challenge: after } = checkCode(challenge, '000000', minutes(1));
    expect(result).toEqual({ ok: false, error: 'wrong', triesLeft: 4 });
    expect(after.triesLeft).toBe(4);
  });

  it('expires after 10 minutes', () => {
    expect(checkCode(challenge, '123456', minutes(10)).result).toEqual({
      ok: false,
      error: 'expired',
    });
  });

  it('locks for 15 minutes after the fifth wrong code', () => {
    let state = challenge;
    let last;
    for (let i = 0; i < MAX_CODE_TRIES; i++) {
      ({ result: last, challenge: state } = checkCode(state, '000000', minutes(1)));
    }
    expect(last).toEqual({ ok: false, error: 'locked', lockedUntil: minutes(16).toISOString() });
    expect(checkCode(state, '123456', minutes(2)).result.ok).toBe(false);
    // After the lock the code has expired too, so she asks for a new one.
    expect(checkCode(state, '123456', minutes(17)).result).toEqual({
      ok: false,
      error: 'expired',
    });
  });
});
