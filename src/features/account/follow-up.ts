import type { AccountMode } from '@/lib/account-rules';
import { routes } from '@/lib/routes';
import { hoursLeft } from '@/lib/stay-rules';
import type { Member } from '@/types/member';
import type { AccountSummary } from '@/server/services/account';

/**
 * "Needs you now" on her account: the few things only she can move forward, most
 * pressing first. Built from the account summary; nothing here reads the database.
 */
export type Todo =
  | {
      kind: 'answerStay';
      id: string;
      href: string;
      name: string;
      listing: string;
      from: string;
      to: string;
      hours: number;
    }
  | { kind: 'answerQuestion'; id: string; href: string; host: string; listing: string }
  | { kind: 'eventRequests'; id: string; href: string; title: string; count: number }
  | { kind: 'planRequests'; id: string; href: string; route: string; count: number }
  | { kind: 'arrival'; id: string; href: string; name: string; listing: string; day: string }
  | { kind: 'review'; id: string; href: string; name: string; title: string; daysLeft: number }
  | { kind: 'verify'; id: string; href: string }
  | { kind: 'photo'; id: string; href: string }
  | { kind: 'contacts'; id: string; href: string };

/** Which side each answer belongs to, so the side she leads with comes first. */
const side: Partial<Record<Todo['kind'], AccountMode>> = {
  answerStay: 'host',
  answerQuestion: 'traveler',
  eventRequests: 'organizer',
  planRequests: 'traveler',
};

export function followUp(
  summary: AccountSummary,
  member: Pick<Member, 'tier' | 'verification' | 'photo'>,
  now: Date,
): Todo[] {
  const answers: Todo[] = [];
  for (const v of summary.host?.waiting ?? []) {
    answers.push({
      kind: 'answerStay',
      id: `stay-${v.stay.id}`,
      href: routes.hostingStay(v.stay.id),
      name: v.guest.firstName,
      listing: v.listing.title,
      from: v.stay.checkIn,
      to: v.stay.checkOut,
      hours: hoursLeft(v.stay, now),
    });
  }
  for (const v of summary.sentStays) {
    if (v.status !== 'question' || !v.stay.question || v.stay.question.answer) continue;
    answers.push({
      kind: 'answerQuestion',
      id: `question-${v.stay.id}`,
      href: routes.stay(v.stay.id),
      host: v.listing.host.firstName,
      listing: v.listing.title,
    });
  }
  const byEvent = new Map<string, number>();
  for (const r of summary.eventRequests) {
    byEvent.set(r.event.event.id, (byEvent.get(r.event.event.id) ?? 0) + 1);
  }
  for (const v of summary.organizing) {
    const count = byEvent.get(v.event.id);
    if (!count) continue;
    answers.push({
      kind: 'eventRequests',
      id: `event-${v.event.id}`,
      href: routes.eventAttendees(v.event.id),
      title: v.event.title,
      count,
    });
  }
  const byPlan = new Map<string, { route: string; count: number }>();
  for (const r of summary.planRequests) {
    const found = byPlan.get(r.plan.plan.id);
    if (found) found.count += 1;
    else byPlan.set(r.plan.plan.id, { route: r.plan.plan.route.join(' → '), count: 1 });
  }
  for (const [id, { route, count }] of byPlan) {
    answers.push({ kind: 'planRequests', id: `plan-${id}`, href: routes.plan(id), route, count });
  }
  // The side she leads with first; otherwise the order above (soonest to expire first).
  const lead = (t: Todo) => (side[t.kind] === summary.mode ? 0 : 1);
  answers.sort((a, b) => lead(a) - lead(b));

  const arrivals: Todo[] = (summary.host?.arrivals ?? []).map((v) => ({
    kind: 'arrival',
    id: `arrival-${v.stay.id}`,
    href: routes.hostingStay(v.stay.id),
    name: v.guest.firstName,
    listing: v.listing.title,
    day: v.stay.checkIn,
  }));

  const reviews: Todo[] = summary.reviews.map((s) => ({
    kind: 'review',
    id: `review-${s.kind}-${s.subjectId}-${s.aboutId}`,
    href: routes.writeReview(s.kind, s.subjectId, s.aboutId),
    name: s.aboutName,
    title: s.title,
    daysLeft: s.daysLeft,
  }));

  const setup: Todo[] = [];
  // A check already sent is with a person: nothing for her to do until it is answered.
  if (
    member.tier === 'pending' &&
    (member.verification === 'none' || member.verification === 'rejected')
  ) {
    setup.push({ kind: 'verify', id: 'verify', href: routes.accountVerification });
  }
  if (!member.photo) setup.push({ kind: 'photo', id: 'photo', href: routes.accountProfile });
  const travelling = summary.nextStay !== null || summary.sentStays.length > 0;
  if (travelling && summary.trustedContacts === 0) {
    setup.push({ kind: 'contacts', id: 'contacts', href: routes.accountContacts });
  }

  return [...answers, ...arrivals, ...reviews, ...setup];
}
