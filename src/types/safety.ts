/** Someone she trusts with her trips: they get a view-only link, never an account. */
export interface TrustedContact {
  id: string;
  name: string;
  /** Email or phone number. Private: only she sees it. */
  contact: string;
}

/** A view-only link to one trip, sent to her trusted contacts. */
export interface TripShare {
  /** Also the link's secret: /share/<token>. */
  token: string;
  memberId: string;
  kind: 'stay' | 'plan';
  subjectId: string;
  createdAt: string;
  stoppedAt?: string;
}
