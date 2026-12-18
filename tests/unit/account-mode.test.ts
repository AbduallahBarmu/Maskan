import { describe, expect, it } from 'vitest';
import { isAccountMode } from '@/lib/account-rules';
import { setMode } from '@/server/services/members';
import { memberStore } from '@/server/store/members';

describe('her account mode', () => {
  it('is one of traveling, hosting or organizing', () => {
    expect(isAccountMode('host')).toBe(true);
    expect(isAccountMode('admin')).toBe(false);
    expect(isAccountMode(undefined)).toBe(false);
  });

  it('is saved with her account, and anything else is refused', async () => {
    expect(await setMode('member-layla', 'organizer')).toBe(true);
    expect((await memberStore().get('member-layla'))?.mode).toBe('organizer');
    expect(await setMode('member-layla', 'moderator')).toBe(false);
    expect((await memberStore().get('member-layla'))?.mode).toBe('organizer');
  });
});
