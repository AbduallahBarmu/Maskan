import { istanbulDay, shiftTimes } from '@/lib/shift-rules';
import { addDays } from '@/lib/stay-rules';
import type { AdminRecords } from '@/server/store/admin';
import type {
  AccountDecision,
  AdminNote,
  AuditEntry,
  CaseEvent,
  Dispute,
  IdCheck,
  ModerationRules,
  Shift,
  StaffMember,
} from '@/types/admin';

/**
 * The admin console's own sample records (Stage 1.8): who works the safety desk, case
 * histories, holds and bans, ID checks, a dispute, the moderation rules, a note and the
 * audit log. Read only by the seed and the tests. Times are relative to when they load.
 */
const start = Date.now();
const minutesAgo = (n: number) => new Date(start - n * 60_000).toISOString();
const hoursAgo = (n: number) => minutesAgo(n * 60);
const daysAgo = (n: number) => hoursAgo(n * 24);

/** Who works the safety desk. The first two sign in (test accounts); Mariam is on the rota. */
export const staff: StaffMember[] = [
  { id: 'staff-admin', name: 'Nadia K.', role: 'supervisor', dutyUntil: '17:00' },
  { id: 'staff-moderator', name: 'Elif S.', role: 'moderator', dutyUntil: '22:00' },
  { id: 'staff-mariam', name: 'Mariam A.', role: 'supervisor', dutyUntil: '09:00' },
];

/** Last night's shift and the coming week's: day, evening and night. */
export const shifts: Shift[] = Array.from({ length: 8 }, (_, n) =>
  addDays(istanbulDay(new Date(start)), n - 1),
).flatMap((day, n) =>
  (
    [
      ['staff-admin', '09:00', '17:00'],
      ['staff-moderator', '14:00', '22:00'],
      ['staff-mariam', '22:00', '09:00'],
    ] as const
  ).map(([staffId, from, to]) => ({
    id: `shift-${staffId}-${n}`,
    staffId,
    ...shiftTimes(day, from, to),
    addedBy: 'staff-admin',
  })),
);

/** Report action chains, by report id. Reports not listed start with "received". */
export const caseHistory: Record<string, CaseEvent[]> = {
  'report-2': [
    { at: daysAgo(2), kind: 'received' },
    { at: daysAgo(2), kind: 'assigned', by: 'staff-moderator', detail: 'staff-moderator' },
    { at: daysAgo(2), kind: 'status', by: 'staff-moderator', detail: 'investigating' },
  ],
  'report-3': [
    { at: minutesAgo(132), kind: 'received' },
    { at: minutesAgo(132), kind: 'markedUrgent' },
    { at: minutesAgo(131), kind: 'paused' },
  ],
  'report-4': [
    { at: minutesAgo(55), kind: 'received' },
    { at: minutesAgo(55), kind: 'markedUrgent' },
  ],
};

/** Who each report is assigned to, by report id. */
export const assignments: Record<string, string> = { 'report-2': 'staff-moderator' };

/** Reports marked as a safety incident: they do not count as a safe stay. */
export const incidents: string[] = [];

/** Holds and bans, by member id. An appeal is decided by someone else. */
export const holds: Record<string, AccountDecision> = {
  'member-selin': {
    by: 'system',
    at: minutesAgo(131),
    reason: 'suspectedMan',
    message: 'Your account is on hold while we review a report.',
    caseRef: 'RPT-0003',
  },
  'member-rabia': {
    by: 'system',
    at: minutesAgo(55),
    reason: 'report',
    message: 'Your account is on hold while we review a report.',
    caseRef: 'RPT-0004',
  },
};

export const bans: Record<string, AccountDecision> = {
  'member-rania': {
    // Bans are supervisor-only; Mariam is the night supervisor.
    by: 'staff-mariam',
    at: daysAgo(14),
    reason: 'fraud',
    blockIdentity: true,
  },
};

/** Warnings sent to an account, by member id. */
export const warnings: Record<string, string[]> = {};

/** ID checks the system could not decide alone. */
export const idChecks: IdCheck[] = [
  {
    id: 'idc-selin',
    memberId: 'member-selin',
    country: 'Türkiye',
    document: 'idCard',
    reason: 'faceMatch',
    submittedAt: hoursAgo(4),
    faceMatch: 58,
    liveness: true,
    documentReal: true,
    expires: '2030-05-01',
    nameMatches: true,
    age: 25,
    status: 'waiting',
    rejections: 0,
  },
  {
    id: 'idc-nur',
    memberId: 'member-nur',
    country: 'Malaysia',
    document: 'passport',
    reason: 'nameDiffers',
    submittedAt: hoursAgo(8),
    faceMatch: 92,
    liveness: true,
    documentReal: true,
    expires: '2031-02-10',
    nameMatches: false,
    age: 27,
    status: 'waiting',
    rejections: 0,
  },
  {
    id: 'idc-dina',
    memberId: 'member-dina',
    country: 'Egypt',
    document: 'idCard',
    reason: 'unreadable',
    submittedAt: hoursAgo(19),
    faceMatch: 71,
    liveness: true,
    documentReal: true,
    expires: '2029-11-30',
    nameMatches: true,
    age: 30,
    status: 'waiting',
    rejections: 1,
  },
];

export const disputes: Dispute[] = [
  {
    id: 'dsp-0995',
    stayId: 'stay-0995',
    openedBy: 'member-noor',
    openedAt: hoursAgo(14),
    guestSays: 'The listing said women-only room, but a man stayed in the flat the first night.',
    hostSays: 'My brother came for one hour to fix the heater. He did not stay.',
    status: 'open',
  },
];

export const rules: ModerationRules = {
  triggerWords: [
    'hotel name',
    'room number',
    'western union',
    'send money first',
    'whatsapp',
    'telegram',
    'my brother will',
    'iban',
  ],
  neverFlag: [
    { phrase: 'halal food walk', by: 'staff-moderator', at: daysAgo(13) },
    { phrase: 'room for my mother', by: 'staff-admin', at: daysAgo(7) },
  ],
  reviewAbove: 0.7,
  pauseAbove: 0.9,
};

/** Notes only staff can read, by member. */
export const notes: AdminNote[] = [
  {
    memberId: 'member-selin',
    by: 'staff-moderator',
    at: daysAgo(1),
    text: 'Asked two hosts for their exact address in the first message.',
  },
];

/** Flagged messages a moderator looked at and found fine, by message id. */
export const clearedFlags: string[] = [];

/** Every staff action, oldest first. */
export const auditLog: AuditEntry[] = [
  {
    id: 'aud-1',
    at: daysAgo(14),
    staffId: 'staff-mariam',
    action: 'ban',
    about: 'Rania',
    reason: 'Fraud or scam',
  },
  {
    id: 'aud-2',
    at: hoursAgo(26),
    staffId: 'staff-mariam',
    action: 'tier',
    about: 'Maryam',
    reason: 'Trusted: 3 good stays',
  },
  {
    id: 'aud-3',
    at: hoursAgo(20),
    staffId: 'staff-moderator',
    action: 'approvedListing',
    about: 'Guesthouse near Sultanahmet',
  },
  {
    id: 'aud-4',
    at: daysAgo(1),
    staffId: 'staff-moderator',
    action: 'note',
    about: 'Selin',
  },
];

/** All of them, as the memory store and the seed take them. */
export function sampleAdminRecords(): AdminRecords {
  return {
    staff,
    shifts,
    caseHistory,
    assignments,
    incidents,
    holds,
    bans,
    warnings,
    idChecks,
    disputes,
    rules,
    notes,
    clearedFlags,
    auditLog,
  };
}
