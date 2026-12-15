import { describe, expect, it } from 'vitest';
import { ageOn, ageRange, daysInMonth, toIsoDate, validateProfile } from '@/lib/profile-rules';

const today = new Date('2026-12-15T12:00:00Z');

describe('age', () => {
  it('counts whole years, before and after the birthday', () => {
    expect(ageOn('1999-03-14', today)).toBe(27);
    expect(ageOn('1999-12-15', today)).toBe(27);
    expect(ageOn('1999-12-16', today)).toBe(26);
    expect(ageOn('not a date', today)).toBeNull();
  });

  it('shows others only a range', () => {
    expect(ageRange(18)).toBe('18to24');
    expect(ageRange(24)).toBe('18to24');
    expect(ageRange(25)).toBe('25to34');
    expect(ageRange(52)).toBe('45to54');
    expect(ageRange(71)).toBe('55plus');
  });
});

describe('dates', () => {
  it('knows month lengths, leap years included', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
  });

  it('builds an ISO date only from a real day', () => {
    expect(toIsoDate(1999, 3, 14)).toBe('1999-03-14');
    expect(toIsoDate(2026, 2, 30)).toBeNull();
    expect(toIsoDate(1999, undefined, 1)).toBeNull();
  });
});

describe('validateProfile', () => {
  const base = {
    displayName: 'Layla',
    bio: '',
    birthDate: '1999-03-14',
    city: 'Casablanca',
    languages: ['Arabic'],
  };

  it('accepts a complete profile with an empty bio', () => {
    expect(validateProfile(base, today)).toEqual({});
  });

  it('needs a name, a date of birth and one language', () => {
    expect(
      validateProfile({ ...base, displayName: '', birthDate: null, languages: [] }, today),
    ).toEqual({ displayName: 'required', birthDate: 'required', languages: 'required' });
  });

  it('is for women 18 and over', () => {
    expect(validateProfile({ ...base, birthDate: '2009-01-01' }, today).birthDate).toBe('tooYoung');
    expect(validateProfile({ ...base, birthDate: '2008-12-15' }, today)).toEqual({});
  });
});
