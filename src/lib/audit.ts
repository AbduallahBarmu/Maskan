import type { AuditAction, AuditLink } from '@/types/admin';

/** The audit log's filter: every action, under the kind of work it belongs to. */
export const AUDIT_GROUPS = {
  access: ['signedIn', 'openedRecord', 'openedChat', 'lookedAtId', 'exportData', 'auditExported'],
  staff: [
    'staffAdded',
    'staffChanged',
    'staffRemoved',
    'permissionsChanged',
    'shiftAdded',
    'shiftRemoved',
    'toSupervisor',
    'answeredRequest',
  ],
  cases: [
    'assigned',
    'status',
    'incident',
    'alertContacts',
    'resolved',
    'dismissed',
    'decidedDispute',
    'decidedAppeal',
  ],
  accounts: [
    'warn',
    'messaged',
    'hold',
    'liftHold',
    'ban',
    'reverseBan',
    'tier',
    'note',
    'signOutAll',
    'deletedAccount',
    'approvedId',
    'rejectedId',
    'askedSelfie',
  ],
  content: [
    'approvedListing',
    'askedChanges',
    'rejectedListing',
    'deletedListing',
    'approvedPlan',
    'rejectedPlan',
    'planTakenDown',
    'planPrivate',
    'planKept',
    'planRestored',
    'approvedEvent',
    'rejectedEvent',
    'eventTakenDown',
    'eventKept',
    'eventRestored',
    'reviewRemoved',
    'reviewKept',
    'reviewRestored',
  ],
  messages: ['announced', 'withdrewNews', 'removedMessage', 'clearedFlag', 'neverFlag', 'rules'],
  system: ['expiredRequest', 'remindedArrival', 'missedArrival'],
} as const satisfies Record<string, readonly AuditAction[]>;
export type AuditGroup = keyof typeof AUDIT_GROUPS;

const PAGES: Record<AuditLink['kind'], string> = {
  member: 'users',
  report: 'reports',
  listing: 'listings',
  plan: 'posts/plan',
  event: 'posts/event',
  review: 'reviews',
  stay: 'bookings',
  chat: 'flagged/chat',
  announcement: 'announcements',
};

/** The console page an entry is about. */
export const auditHref = ({ kind, id }: AuditLink) => `/admin/${PAGES[kind]}/${id}`;

/**
 * One cell of a downloaded table. A spreadsheet runs a cell that starts with = + - or @ as
 * a formula, and members choose some of these words, so those get a quote mark in front.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
