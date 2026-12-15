import type { Member } from '@/types/member';

/**
 * Sample members until real sign-in exists (Phase 2).
 * Set Layla's tier to 'pending' to see the "check your identity first" gate.
 */
export const members: Member[] = [
  {
    id: 'member-layla',
    firstName: 'Layla',
    ageRange: '18 to 24',
    languages: 'Arabic, French, basic English',
    tier: 'verified',
    checkedOn: '2026-12-02',
  },
];

/** The member every page treats as signed in. */
export const SIGNED_IN_MEMBER_ID = 'member-layla';
