import type { AccountMode } from '@/lib/account-rules';

/** Who an announcement is for: every member, or those with one role. */
export const AUDIENCES = ['everyone', 'traveler', 'host', 'organizer'] as const satisfies readonly (
  'everyone' | AccountMode
)[];
export type Audience = (typeof AUDIENCES)[number];

/** News from Maskan to many members at once. What staff tell one woman is a Notice. */
export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: Audience;
  /** Also shown on Home until she closes it. */
  important: boolean;
  /** Staff id. Members read "Maskan". */
  by: string;
  createdAt: string;
  startsAt: string;
  /** Gone from every member's news from then on. None: it stays. */
  endsAt?: string;
  withdrawnAt?: string;
  withdrawnBy?: string;
}
