/**
 * What Maskan tells a member in her account: "Messages from Maskan". The database's
 * `notice_kind` list is made from it.
 */
export const NOTICE_KINDS = [
  /** A warning, in the text's words. */
  'warning',
  /** Staff wrote to her. */
  'message',
  /** Her account is on hold, in the words of whoever decided. */
  'hold',
  /** A hold or a ban ended. */
  'reopened',
  /** Her appeal was read by someone else, and the decision stands. */
  'appealKept',
  /** Her appeal about a listing, trip, event or review was upheld: it is live again. */
  'appealUpheld',
  /** A report she sent was closed: we acted, or no rule was broken. */
  'reportActed',
  'reportNoRule',
  /** What staff did to her trip or event. */
  'takenDown',
  'restored',
  'linkOnly',
  /** What staff did to a review she wrote. */
  'reviewRemoved',
  'reviewRestored',
  /** Staff deleted her listing, for the reason in the text. */
  'listingDeleted',
  /** Staff deleted the listing she had booked, or asked to stay at. */
  'stayCancelled',
  'requestCancelled',
] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

/** What a notice is about, when she can open it. */
export const NOTICE_SUBJECTS = ['plan', 'event', 'listing', 'report', 'review', 'stay'] as const;
export type NoticeSubject = (typeof NOTICE_SUBJECTS)[number];

export interface Notice {
  id: string;
  memberId: string;
  kind: NoticeKind;
  at: string;
  /** Staff id, or "system". For staff only: she reads "Maskan". */
  by: string;
  /** Words written for her: the message, the warning, or why it was taken down. */
  text?: string;
  /** Her trip, event or listing, who her review is about, or the number of her report. */
  title?: string;
  subject?: { kind: NoticeSubject; id: string };
  /** Holds: when it ends by itself. */
  until?: string;
  /** The case staff wrote it from. For staff only: she never learns a report is behind it. */
  reportId?: string;
  readAt?: string;
}
