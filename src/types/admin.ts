/**
 * The admin console (Stage 1.8). Staff are moderators, admins (stored as `supervisor`) or
 * owners, who alone decide what the others may do. Everything a staff member does is
 * written to the audit log.
 */
export type StaffRole = 'moderator' | 'supervisor' | 'owner';

export interface StaffMember {
  /** The account id she signs in with (src/server/db/sample/members.ts). */
  id: string;
  /** As colleagues see her: first name and initial. */
  name: string;
  role: StaffRole;
  /** Her usual end of day, 24-hour "HH:MM". Who is on duty comes from her shifts. */
  dutyUntil: string;
  /** When she left the staff. Kept so that what she decided still shows her name. */
  leftAt?: string;
}

/** Hours a staff member is on duty. */
export interface Shift {
  id: string;
  staffId: string;
  start: string;
  end: string;
  /** The admin who planned it. */
  addedBy: string;
}

/** Everything the audit log records. The database's `audit_action` list is made from it. */
export const AUDIT_ACTIONS = [
  'openedChat',
  'lookedAtId',
  'assigned',
  'status',
  'hold',
  'liftHold',
  'ban',
  'reverseBan',
  'warn',
  'removedMessage',
  'dismissed',
  'resolved',
  'incident',
  'alertContacts',
  'messaged',
  'toSupervisor',
  'answeredRequest',
  'approvedId',
  'rejectedId',
  'askedSelfie',
  'approvedListing',
  'askedChanges',
  'rejectedListing',
  'deletedListing',
  'approvedEvent',
  'rejectedEvent',
  'approvedPlan',
  'rejectedPlan',
  'tier',
  'note',
  'signOutAll',
  'exportData',
  'deletedAccount',
  'clearedFlag',
  'neverFlag',
  'decidedDispute',
  'decidedAppeal',
  'planTakenDown',
  'planPrivate',
  'planKept',
  'planRestored',
  'eventTakenDown',
  'eventKept',
  'eventRestored',
  'reviewRemoved',
  'reviewKept',
  'reviewRestored',
  'shiftAdded',
  'shiftRemoved',
  'rules',
  'signedIn',
  'openedRecord',
  'staffAdded',
  'staffChanged',
  'staffRemoved',
  'permissionsChanged',
  'auditExported',
  'announced',
  'withdrewNews',
  // Written by timed jobs, not by a person (staffId SYSTEM_ACTOR).
  'expiredRequest',
  'remindedArrival',
  'missedArrival',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** What members post and staff approve, take down and restore. */
export type PostKind = 'plan' | 'event';

/** Who took a live trip or event down, or removed a review, when, and why in words its owner reads. */
export interface Takedown {
  by: string;
  at: string;
  reason: string;
}

/** What an entry is about, so the log can open it. */
export const AUDIT_LINK_KINDS = [
  'member',
  'report',
  'listing',
  'plan',
  'event',
  'review',
  'stay',
  'chat',
  'announcement',
] as const;
export interface AuditLink {
  kind: (typeof AUDIT_LINK_KINDS)[number];
  id: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  staffId: string;
  action: AuditAction;
  /** Who or what it was about, as written at the time: "Selin", "RPT-0003". */
  about: string;
  /** Why, or the case it belongs to. */
  reason?: string;
  /** None for entries from before Dec 2026, and for what has no page. */
  link?: AuditLink;
}

/** Steps in a report's action chain. The database's `case_event_kind` list is made from it. */
export const CASE_EVENT_KINDS = [
  'received',
  'markedUrgent',
  'assigned',
  'released',
  'openedChat',
  'paused',
  'status',
  'hold',
  'ban',
  'warned',
  'removedMessage',
  'incident',
  'alert',
  'toSupervisor',
  'answered',
  'liftedHold',
  'messaged',
  'toldReporter',
  'dismissed',
  'resolved',
] as const;
export type CaseEventKind = (typeof CASE_EVENT_KINDS)[number];

export interface CaseEvent {
  at: string;
  kind: CaseEventKind;
  /** Staff id; none for what the system did. */
  by?: string;
  /** A name or detail the line needs, e.g. who it was assigned to. */
  detail?: string;
}

export type HoldLength = 'review' | 'days7' | 'days30';
export type HoldReason = 'report' | 'suspectedMan' | 'fraud' | 'rules';
export type BanReason = 'man' | 'fraud' | 'safety' | 'repeated';

/** Why an account is on hold or closed, and who decided. Appeals go to someone else. */
export interface AccountDecision {
  by: string;
  at: string;
  reason: HoldReason | BanReason;
  /** Holds only: when it ends by itself; none means until the review ends. */
  until?: string;
  message?: string;
  /** Holds only: her listings, plans and events are hidden while on hold. */
  hideContent?: boolean;
  /** Bans only: her ID and phone cannot sign up again. */
  blockIdentity?: boolean;
  caseRef?: string;
}

/** Why a person decides. 'person': no ID service yet (D-6), so a moderator checks every ID. */
export type IdCheckReason = 'faceMatch' | 'unreadable' | 'nameDiffers' | 'expired' | 'person';
export type IdCheckStatus = 'waiting' | 'approved' | 'rejected' | 'newSelfie';
export type IdRejectReason = 'face' | 'unreadable' | 'expired' | 'man' | 'other';

/** An ID check the system could not decide alone. Photos stay with the vendor (D-6). */
export interface IdCheck {
  id: string;
  memberId: string;
  reason: IdCheckReason;
  submittedAt: string;
  /** What the ID vendor read and scored. None until there is a vendor (reason 'person'). */
  country?: string;
  document?: 'passport' | 'idCard';
  /** Face match, 0 to 100; 80 passes. */
  faceMatch?: number;
  liveness?: boolean;
  documentReal?: boolean;
  /** ISO date the ID expires. */
  expires?: string;
  nameMatches?: boolean;
  age?: number;
  status: IdCheckStatus;
  /** Rejections so far: after 2 she can appeal to a person. */
  rejections: number;
  decidedBy?: string;
  decidedAt?: string;
  rejectReason?: IdRejectReason;
  message?: string;
  note?: string;
  /** Her request for a second review: a different moderator decides. */
  appeal?: string;
  /** Who made the decision she appealed. */
  firstDecidedBy?: string;
  /** Her ID photo and selfie were deleted from storage then. */
  photosRemovedAt?: string;
}

export type DisputeOutcome = 'noRuleBroken' | 'hostBroke' | 'guestBroke';

/** A guest or host disagrees about a stay. Money is never on Maskan: we record, not refund. */
export interface Dispute {
  id: string;
  stayId: string;
  openedBy: string;
  openedAt: string;
  guestSays: string;
  hostSays: string;
  status: 'open' | 'decided';
  outcome?: DisputeOutcome;
  incident?: boolean;
  recheckListing?: boolean;
  message?: string;
  decidedBy?: string;
}

/** What a moderator asks an admin for: a 30-day hold, a ban, or a look at a case. */
export const STAFF_REQUEST_KINDS = ['longHold', 'ban', 'case'] as const;
export type StaffRequestKind = (typeof STAFF_REQUEST_KINDS)[number];
/** `approved` also means handled, for a case. */
export type StaffRequestStatus = 'waiting' | 'approved' | 'refused';

export interface StaffRequest {
  id: string;
  kind: StaffRequestKind;
  /** The account it is about; none for a case about no one. */
  memberId?: string;
  reportId?: string;
  /** For a hold or a ban: the reason the moderator chose. */
  reason?: HoldReason | BanReason;
  /** Why, in the moderator's words. */
  note: string;
  by: string;
  at: string;
  status: StaffRequestStatus;
  answeredBy?: string;
  answeredAt?: string;
  answer?: string;
}

export type AppealDecision = 'lift' | 'warning' | 'keep';

export interface ModerationRules {
  /** Words and phrases that send a message to a person. */
  triggerWords: string[];
  /** Phrases that never flag, with who added them. */
  neverFlag: Array<{ phrase: string; by: string; at: string }>;
  /** Send to a person when the score is above this. */
  reviewAbove: 0.6 | 0.7 | 0.8;
  /** Pause the sender at once when above this; null: never. */
  pauseAbove: 0.9 | 0.95 | null;
}

export interface AdminNote {
  memberId: string;
  by: string;
  at: string;
  text: string;
}
