import type { Appeal, Report } from '@/types/report';
import { SIGNED_IN_MEMBER_ID } from './members';

/**
 * Reports, from every page that has a Report link, and appeals against a hold or ban.
 * Changed in place by the reports service. Layla has followed two earlier reports.
 */
const start = new Date();
const daysAgo = (n: number) => new Date(start.getTime() - n * 86_400_000).toISOString();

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
];

export const appeals: Appeal[] = [];
