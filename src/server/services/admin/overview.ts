import 'server-only';
import { isoDay } from '@/lib/stay-rules';
import { incidents } from '../../mock/admin';
import { listings } from '../../mock/listings';
import { reports } from '../../mock/reports';
import { stays } from '../../mock/stays';
import { getSearchableListings } from '../listings';
import { realMembers } from './core';
import { averageFirstAnswer } from './reports';

/** The overview's platform numbers, from the sample data (Stage 1.8). */
export async function getPlatformNumbers(now: Date) {
  const weekAgo = now.getTime() - 7 * 86_400_000;
  const weekAgoDay = isoDay(new Date(weekAgo));
  const today = isoDay(now);
  return {
    verifiedThisWeek: (await realMembers()).filter(
      (m) => m.verification === 'verified' && (m.checkedOn ?? '') >= weekAgoDay,
    ).length,
    liveListings: (await getSearchableListings()).length,
    totalListings: listings.length,
    staysThisWeek: stays.filter(
      (s) => s.status === 'completed' && s.checkOut >= weekAgoDay && s.checkOut <= today,
    ).length,
    incidentsThisWeek: reports.filter(
      (r) => incidents.has(r.id) && Date.parse(r.createdAt) >= weekAgo,
    ).length,
    firstAnswerMinutes: await averageFirstAnswer(),
  };
}
