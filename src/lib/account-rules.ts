/** Sign-up, sign-in and one-time code rules, shared by the screens and the server. */

export const PASSWORD_MIN_LENGTH = 10;
export const CODE_LENGTH = 6;
export const CODE_TTL_MINUTES = 10;
export const MAX_CODE_TRIES = 5;
export const LOCK_MINUTES = 15;

export type ContactKind = 'email' | 'phone';

/** "layla@maskan.com" is an email; "+90 555 123 45 67" is a phone number. */
export function contactKind(contact: string): ContactKind | null {
  const value = contact.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'email';
  const digits = value.replace(/[\s().-]/g, '');
  if (/^\+?\d{8,15}$/.test(digits)) return 'phone';
  return null;
}

/** Same contact, written one way: lower-case email, phone digits with a leading +. */
export function normaliseContact(contact: string): string {
  const value = contact.trim();
  if (contactKind(value) === 'email') return value.toLowerCase();
  const digits = value.replace(/[^\d]/g, '');
  return value.startsWith('+') ? `+${digits}` : digits;
}

export interface SignUpInput {
  contact: string;
  password: string;
  displayName: string;
}

export interface SignUpErrors {
  contact?: 'required' | 'invalid' | 'taken';
  password?: 'tooShort';
  displayName?: 'required';
}

export function validateSignUp(input: SignUpInput): SignUpErrors {
  const errors: SignUpErrors = {};
  if (!input.contact.trim()) errors.contact = 'required';
  else if (!contactKind(input.contact)) errors.contact = 'invalid';
  if (input.password.length < PASSWORD_MIN_LENGTH) errors.password = 'tooShort';
  if (!input.displayName.trim()) errors.displayName = 'required';
  return errors;
}

export type Role = 'traveler' | 'host' | 'organizer' | 'moderator' | 'admin';

/** Which side of Maskan she is using now; her account page leads with it. */
export const ACCOUNT_MODES = ['traveler', 'host', 'organizer'] as const;
export type AccountMode = (typeof ACCOUNT_MODES)[number];

export function isAccountMode(value: unknown): value is AccountMode {
  return (ACCOUNT_MODES as readonly unknown[]).includes(value);
}

/**
 * The sides of Maskan she really has: travel and host from her roles, and organizing
 * from the Organizer role or from running events (anyone verified may create one).
 */
export function accountSides(roles: readonly Role[], organizesEvents: boolean): AccountMode[] {
  return ACCOUNT_MODES.filter((mode) =>
    mode === 'organizer' ? roles.includes('organizer') || organizesEvents : roles.includes(mode),
  );
}

/** The side her account leads with: the one she saved if she still has it, else her first. */
export function leadSide(
  saved: AccountMode | undefined,
  sides: readonly AccountMode[],
): AccountMode {
  if (saved && sides.includes(saved)) return saved;
  return sides[0] ?? 'traveler';
}

/** Staff work in the back office (/admin), not the member app. */
export function isStaff(roles: readonly Role[]): boolean {
  return roles.includes('admin') || roles.includes('moderator');
}

/** The sign-up choice "Travel, Host or Both". Organizing is added later from the account. */
export type JoinChoice = 'travel' | 'host' | 'both';

export function rolesFor(choice: JoinChoice): Role[] {
  return { travel: ['traveler'], host: ['host'], both: ['traveler', 'host'] }[choice] as Role[];
}

/** A one-time code sent by SMS or email, and how it has been used so far. */
export interface CodeChallenge {
  code: string;
  /** ISO time the code stops working. */
  expiresAt: string;
  triesLeft: number;
  /** ISO time the lock ends, after too many wrong codes. */
  lockedUntil?: string;
}

export function newChallenge(code: string, now: Date): CodeChallenge {
  return {
    code,
    expiresAt: new Date(now.getTime() + CODE_TTL_MINUTES * 60_000).toISOString(),
    triesLeft: MAX_CODE_TRIES,
  };
}

export type CodeCheck =
  | { ok: true }
  | { ok: false; error: 'format' }
  | { ok: false; error: 'wrong'; triesLeft: number }
  | { ok: false; error: 'expired' }
  | { ok: false; error: 'locked'; lockedUntil: string };

/**
 * Checks a code and returns the challenge as it is afterwards. A wrong code uses a
 * try; the fifth wrong code locks the contact for 15 minutes. A typo in the format
 * (not six digits) does not use a try. When the challenge keeps a hash of the code,
 * `encode` turns what she typed into the same hash.
 */
export function checkCode(
  challenge: CodeChallenge,
  input: string,
  now: Date,
  encode: (code: string) => string = (code) => code,
): { result: CodeCheck; challenge: CodeChallenge } {
  if (challenge.lockedUntil && now < new Date(challenge.lockedUntil)) {
    return {
      result: { ok: false, error: 'locked', lockedUntil: challenge.lockedUntil },
      challenge,
    };
  }
  const code = input.replace(/\s/g, '');
  if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) {
    return { result: { ok: false, error: 'format' }, challenge };
  }
  if (now >= new Date(challenge.expiresAt)) {
    return { result: { ok: false, error: 'expired' }, challenge };
  }
  if (encode(code) === challenge.code) return { result: { ok: true }, challenge };

  const triesLeft = challenge.triesLeft - 1;
  if (triesLeft <= 0) {
    const lockedUntil = new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString();
    return {
      result: { ok: false, error: 'locked', lockedUntil },
      challenge: { ...challenge, triesLeft: 0, lockedUntil },
    };
  }
  return {
    result: { ok: false, error: 'wrong', triesLeft },
    challenge: { ...challenge, triesLeft },
  };
}
