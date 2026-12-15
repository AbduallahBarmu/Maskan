import type { VerificationTier } from '@/types/listing';

export interface Member {
  firstName: string;
  ageRange: string;
  languages: string;
  tier: VerificationTier;
  /** ISO date of her last ID check. */
  checkedOn: string;
}

/** The signed-in traveler, until real sign-in exists. Set tier to 'pending' to see the verification gate. */
export const currentMember: Member = {
  firstName: 'Layla',
  ageRange: '18 to 24',
  languages: 'Arabic, French, basic English',
  tier: 'verified',
  checkedOn: '2026-12-02',
};
