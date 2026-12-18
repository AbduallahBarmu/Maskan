import type { Standing } from './report';
import type { AccountMode, Role } from '@/lib/account-rules';
import type { AgeRange } from '@/lib/profile-rules';
import type { VerificationTier } from './listing';

export type VerificationStatus = 'none' | 'pending' | 'verified' | 'rejected';

/** A member as the server knows her. Never sent whole to other members. */
export interface Member {
  id: string;
  /** The name others see. A first name is enough. */
  firstName: string;
  photo?: string;
  /** Email or phone she signed up with. Private. */
  contact: string;
  roles: Role[];
  /** The side she chose on her account page; unset until she picks one. */
  mode?: AccountMode;
  tier: VerificationTier;
  verification: VerificationStatus;
  /** ISO date of her last ID check. */
  checkedOn?: string;
  /** ISO date of birth. Private: others see only the age range. */
  birthDate: string;
  /** City she is in now. */
  city: string;
  homeCity?: string;
  bio: string;
  /** Languages she can talk in, in English, e.g. "Arabic" or "basic English". */
  languages: string[];
  prayerFoodNeeds?: string;
  /** ISO date she joined. */
  memberSince: string;
  completedStays: number;
  /** Her own choice: shown on her listings so guests can look for a hijabi host. */
  wearsHijab?: boolean;
  /** Active unless an urgent report holds her account, or it is closed. */
  standing?: Standing;
  /** Set when she deleted her account. Nothing about her is shown any more. */
  deletedAt?: string;
  /** For hosts: why she hosts, e.g. "Hosts for income and reward". */
  hostingNote?: string;
}

/** What another verified woman may see about a member. */
export interface PublicProfile {
  id: string;
  firstName: string;
  photo?: string;
  ageRange: AgeRange;
  languages: string[];
  city: string;
  homeCity?: string;
  bio: string;
  roles: Role[];
  tier: VerificationTier;
  checkedOn?: string;
  memberSince: string;
  completedStays: number;
  prayerFoodNeeds?: string;
  hostingNote?: string;
}
