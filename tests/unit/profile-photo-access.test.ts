import { describe, expect, it } from 'vitest';
import { maySeeProfilePhotos } from '@/server/services/profile-photos';
import type { Member } from '@/types/member';

const member = (tier: Member['tier'], roles: Member['roles'] = []) => ({ tier, roles }) as Member;

describe('who may see uploaded profile photos', () => {
  it('leaves out visitors and women still to verify', () => {
    expect(maySeeProfilePhotos(null)).toBe(false);
    expect(maySeeProfilePhotos(member('pending'))).toBe(false);
  });
  it('lets verified women see them', () => {
    expect(maySeeProfilePhotos(member('verified'))).toBe(true);
  });
});
