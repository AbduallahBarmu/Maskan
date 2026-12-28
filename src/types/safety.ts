/**
 * Someone she saved before trusted contacts left Maskan. Nothing adds or shows them now;
 * they are only in the file of her data and go when she deletes her account.
 */
export interface TrustedContact {
  id: string;
  name: string;
  /** Email or phone number. Private: only she sees it. */
  contact: string;
}

/** A view-only link to one trip, which she sends to anyone she trusts. */
export interface TripShare {
  /** Also the link's secret: /share/<token>. */
  token: string;
  memberId: string;
  kind: 'stay' | 'plan';
  subjectId: string;
  createdAt: string;
  stoppedAt?: string;
}
