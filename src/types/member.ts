import type { VerificationTier } from './listing';

/** What a host sees about a guest. Never her ID. */
export interface Member {
  id: string;
  firstName: string;
  ageRange: string;
  languages: string;
  tier: VerificationTier;
  /** ISO date of her last ID check. */
  checkedOn: string;
}
