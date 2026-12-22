/** What a report is about. Each kind points at one thing a member can see. */
export type ReportTarget =
  | { kind: 'member'; memberId: string }
  | { kind: 'listing'; listingId: string }
  | { kind: 'plan'; planId: string }
  | { kind: 'event'; eventId: string }
  | { kind: 'message'; threadId: string; messageId: string }
  | { kind: 'review'; reviewId: string }
  /** "Report a problem" with nothing in particular: the site, a bug, anything else. */
  | { kind: 'general' };

export type ReportTargetKind = ReportTarget['kind'];

export type ReportCategory =
  'safety' | 'suspectedMan' | 'harassment' | 'fraud' | 'rules' | 'spam' | 'other';

/** Open until a moderator picks it up; then investigating, and resolved or dismissed. */
export type ReportStatus = 'open' | 'investigating' | 'resolved' | 'dismissed';

export interface Report {
  id: string;
  /** RPT-####, shown to the reporter. */
  reference: string;
  reporterId: string;
  target: ReportTarget;
  /** The member it is about: the listing's host, the message's sender. None for general. */
  subjectId?: string;
  category: ReportCategory;
  details: string;
  /** Screenshots she attached: their keys in private storage, cleaned of metadata. */
  pictures?: string[];
  urgent: boolean;
  status: ReportStatus;
  /** What the reporter is told when it closes. Never who did what to whom. */
  outcome?: 'actionTaken' | 'noRuleBroken';
  createdAt: string;
}

/**
 * Where an account stands. An urgent report puts the account it is about on hold while
 * a moderator looks: she cannot book, host or message. A confirmed man, fraud or safety
 * incident closes it for good.
 */
export type Standing = 'active' | 'onHold' | 'banned';

/** Something of hers that staff refused or removed, which she can appeal. */
export type AppealSubject = 'listing' | 'event' | 'plan' | 'review';

/** What she appeals: her hold or ban, a rejected listing, event or plan, or a removed review. */
export type AppealAbout = Exclude<Standing, 'active'> | AppealSubject;

export interface Appeal {
  id: string;
  memberId: string;
  text: string;
  at: string;
  about: AppealAbout;
  /** The listing (host listing id), event, plan or review, for those appeals. */
  subjectId?: string;
  /** Set by a staff member other than the one who decided the hold or ban. */
  decision?: 'lift' | 'warning' | 'keep';
  decidedBy?: string;
  decidedAt?: string;
}
