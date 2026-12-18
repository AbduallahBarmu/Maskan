import { describe, expect, it } from 'vitest';
import {
  base32Decode,
  base32Encode,
  groupedKey,
  matchTotp,
  newTotpSecret,
  totpCode,
  totpStep,
} from '@/lib/totp';

// RFC 6238, appendix B: the SHA-1 secret "12345678901234567890" and its 8-digit codes;
// the 6-digit code is the last six.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('authenticator codes', () => {
  it('match the published test values', () => {
    expect(totpCode(RFC_SECRET, totpStep(new Date(59_000)))).toBe('287082');
    expect(totpCode(RFC_SECRET, totpStep(new Date(1_111_111_109_000)))).toBe('081804');
    expect(totpCode(RFC_SECRET, totpStep(new Date(1_234_567_890_000)))).toBe('005924');
    expect(totpCode(RFC_SECRET, totpStep(new Date(2_000_000_000_000)))).toBe('279037');
  });

  it('round-trips base32 and makes 32-letter keys', () => {
    const secret = newTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(groupedKey(secret)))).toBe(secret);
  });

  it('accepts the code from 30 seconds either side, not further, and never twice', () => {
    const secret = newTotpSecret();
    const now = new Date('2026-12-18T10:00:15Z');
    const step = totpStep(now);
    expect(matchTotp(secret, totpCode(secret, step), now)).toBe(step);
    expect(matchTotp(secret, totpCode(secret, step - 1), now)).toBe(step - 1);
    expect(matchTotp(secret, totpCode(secret, step + 1), now)).toBe(step + 1);
    expect(matchTotp(secret, totpCode(secret, step - 2), now)).toBeNull();
    expect(matchTotp(secret, totpCode(secret, step), now, step)).toBeNull();
    expect(matchTotp(secret, '12345', now)).toBeNull();
    expect(matchTotp(secret, 'abcdef', now)).toBeNull();
  });
});
