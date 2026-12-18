/** Profile rules: age from date of birth, the age range others see, required fields. */

export const MIN_AGE = 18;

export type AgeRange = '18to24' | '25to34' | '35to44' | '45to54' | '55plus';

/** Whole years between an ISO date of birth and today. */
export function ageOn(birthDate: string, today: Date): number | null {
  const birth = new Date(`${birthDate}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** Others never see the exact age, only the range. */
export function ageRange(age: number): AgeRange {
  if (age < 25) return '18to24';
  if (age < 35) return '25to34';
  if (age < 45) return '35to44';
  if (age < 55) return '45to54';
  return '55plus';
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** "1999-03-14" from separate year, month (1 to 12) and day, or null if incomplete. */
export function toIsoDate(year?: number, month?: number, day?: number): string | null {
  if (!year || !month || !day || day > daysInMonth(year, month)) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export interface ProfileInput {
  displayName: string;
  bio: string;
  birthDate: string | null;
  city: string;
  languages: string[];
  prayerFoodNeeds?: string;
}

export interface ProfileErrors {
  displayName?: 'required';
  birthDate?: 'required' | 'tooYoung';
  languages?: 'required';
  /** The photo she chose could not be read. */
  photo?: 'notImage';
}

export const BIO_MAX_LENGTH = 400;

export function validateProfile(input: ProfileInput, today: Date): ProfileErrors {
  const errors: ProfileErrors = {};
  if (!input.displayName.trim()) errors.displayName = 'required';
  if (!input.birthDate) errors.birthDate = 'required';
  else {
    const age = ageOn(input.birthDate, today);
    if (age === null) errors.birthDate = 'required';
    else if (age < MIN_AGE) errors.birthDate = 'tooYoung';
  }
  if (input.languages.length === 0) errors.languages = 'required';
  return errors;
}
