import 'server-only';
import { isoDay } from '@/lib/stay-rules';
import { adminStore } from '../../store/admin';
import { reportStore } from '../../store/reports';
import { stayStore } from '../../store/stays';
import { getAllListings, getSearchableListings } from '../listings';
import { realMembers } from './core';
import { averageFirstAnswer } from './reports';

/** The overview's platform numbers. */
export async function getPlatformNumbers(now: Date) {
  const weekAgo = now.getTime() - 7 * 86_400_000;
  const weekAgoDay = isoDay(new Date(weekAgo));
  const today = isoDay(now);
  const incidents = await adminStore().incidents();
  return {
    verifiedThisWeek: (await realMembers()).filter(
      (m) => m.verification === 'verified' && (m.checkedOn ?? '') >= weekAgoDay,
    ).length,
    liveListings: (await getSearchableListings()).length,
    totalListings: (await getAllListings()).length,
    staysThisWeek: (await stayStore().all()).filter(
      (s) => s.status === 'completed' && s.checkOut >= weekAgoDay && s.checkOut <= today,
    ).length,
    incidentsThisWeek: (await reportStore().all()).filter(
      (r) => incidents.has(r.id) && Date.parse(r.createdAt) >= weekAgo,
    ).length,
    firstAnswerMinutes: await averageFirstAnswer(),
  };
}
