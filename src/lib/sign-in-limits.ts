/**
 * Limits that slow down someone guessing a password or flooding a phone with codes.
 * A wrong code is limited by the code itself (5 tries, then a 15-minute lock, see
 * account-rules.ts); these limit each email or phone number across codes and passwords.
 */

/** Wrong passwords for one contact in the window before sign-in by password pauses. */
export const MAX_PASSWORD_FAILURES = 10;
export const PASSWORD_WINDOW_MINUTES = 15;

/** Codes sent to one contact in the window before sending pauses. */
export const MAX_CODES_PER_WINDOW = 5;
export const CODE_WINDOW_MINUTES = 60;

/**
 * When the pause ends, or null when she may try. `times` are the earlier failures (or
 * codes sent) for this contact, in any order.
 */
export function pausedUntil(
  times: readonly Date[],
  max: number,
  windowMinutes: number,
  now: Date,
): Date | null {
  const windowMs = windowMinutes * 60_000;
  const recent = times
    .filter((t) => now.getTime() - t.getTime() < windowMs)
    .sort((a, b) => a.getTime() - b.getTime());
  if (recent.length < max) return null;
  // The pause ends when the oldest of the last `max` falls out of the window.
  return new Date(recent[recent.length - max].getTime() + windowMs);
}
