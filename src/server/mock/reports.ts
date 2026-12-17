import type { Appeal, Report } from '@/types/report';
import { SIGNED_IN_MEMBER_ID } from '../db/sample/members';

/**
 * Reports, from every page that has a Report link, and appeals against a hold, a ban, or a rejected listing or event.
 * Changed in place by the reports service. Layla has followed two earlier reports.
 */
const start = new Date();
const daysAgo = (n: number) => new Date(start.getTime() - n * 86_400_000).toISOString();
const minutesAgo = (n: number) => new Date(start.getTime() - n * 60_000).toISOString();

export const reports: Report[] = [
  {
    id: 'report-1',
    reference: 'RPT-0001',
    reporterId: SIGNED_IN_MEMBER_ID,
    target: { kind: 'plan', planId: 'bursa-autumn' },
    subjectId: 'member-sena',
    category: 'spam',
    details: 'Looked like an advert.',
    urgent: false,
    status: 'dismissed',
    outcome: 'noRuleBroken',
    createdAt: daysAgo(30),
  },
  {
    id: 'report-2',
    reference: 'RPT-0002',
    reporterId: SIGNED_IN_MEMBER_ID,
    target: { kind: 'member', memberId: 'member-noor' },
    subjectId: 'member-noor',
    category: 'harassment',
    details: 'Kept messaging after I said no.',
    urgent: false,
    status: 'investigating',
    createdAt: daysAgo(2),
  },
  // The admin console's queue (Stage 1.8).
  {
    id: 'report-3',
    reference: 'RPT-0003',
    reporterId: SIGNED_IN_MEMBER_ID,
    target: { kind: 'message', threadId: 'thread-selin', messageId: 'selin-gift' },
    subjectId: 'member-selin',
    category: 'suspectedMan',
    details:
      'On a voice call it was clearly a man. Then she asked for my hotel name and room number.',
    urgent: true,
    status: 'open',
    createdAt: minutesAgo(132),
  },
  {
    id: 'report-4',
    reference: 'RPT-0004',
    reporterId: 'member-aisha',
    target: { kind: 'plan', planId: 'konya-ankara' },
    subjectId: 'member-rabia',
    category: 'safety',
    details: 'She wants everyone to move to WhatsApp and meet at her friend’s flat.',
    urgent: true,
    status: 'open',
    createdAt: minutesAgo(55),
  },
  {
    id: 'report-5',
    reference: 'RPT-0005',
    reporterId: 'member-noor',
    target: { kind: 'listing', listingId: 'room-near-university' },
    subjectId: 'member-maryam',
    category: 'fraud',
    details: 'A message asked me for a deposit before the host accepted.',
    urgent: false,
    status: 'open',
    createdAt: minutesAgo(300),
  },
  {
    id: 'report-6',
    reference: 'RPT-0006',
    reporterId: 'member-fatima',
    target: { kind: 'event', eventId: 'bosphorus-sunset' },
    subjectId: 'member-maryam',
    category: 'spam',
    details: 'The description sells scarves.',
    urgent: false,
    status: 'open',
    createdAt: daysAgo(2),
  },
  {
    id: 'report-7',
    reference: 'RPT-0007',
    reporterId: 'member-hatice',
    target: { kind: 'review', reviewId: 'review-3' },
    subjectId: SIGNED_IN_MEMBER_ID,
    category: 'rules',
    details: 'The review mentions my street.',
    urgent: false,
    status: 'open',
    createdAt: daysAgo(3),
  },
];

export const appeals: Appeal[] = [
  {
    id: 'appeal-1',
    memberId: 'member-rania',
    about: 'banned',
    at: daysAgo(1),
    text: 'I did not sell anything. The event was a free henna evening; I only said guests could buy henna from a shop nearby.',
  },
];
