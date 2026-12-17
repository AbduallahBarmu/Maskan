import { describe, expect, it } from 'vitest';
import { checkCode, newChallenge } from '@/lib/account-rules';
import { pausedUntil } from '@/lib/sign-in-limits';

const now = new Date('2026-12-17T10:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

describe('pausedUntil', () => {
  it('lets her try while she is under the limit', () => {
    expect(pausedUntil([minutesAgo(1), minutesAgo(2)], 3, 15, now)).toBeNull();
  });

  it('pauses at the limit until the oldest try leaves the window', () => {
    const tries = [minutesAgo(1), minutesAgo(10), minutesAgo(5)];
    expect(pausedUntil(tries, 3, 15, now)).toEqual(
      new Date(minutesAgo(10).getTime() + 15 * 60_000),
    );
  });

  it('forgets tries older than the window', () => {
    expect(pausedUntil([minutesAgo(20), minutesAgo(30), minutesAgo(1)], 3, 15, now)).toBeNull();
  });
});

describe('checkCode with a hashed code', () => {
  const encode = (code: string) => `hash:${code}`;
  const challenge = newChallenge(encode('123456'), now);

  it('matches what she typed through the same hash', () => {
    expect(checkCode(challenge, '123 456', now, encode).result).toEqual({ ok: true });
  });

  it('never matches the stored hash typed as is', () => {
    expect(checkCode(challenge, '123456', now).result).toMatchObject({ ok: false });
  });
});
