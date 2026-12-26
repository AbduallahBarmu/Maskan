import type { EventInput, MaskanEvent } from '@/types/event';
import type { PlanInput } from '@/types/plan';

/**
 * What a moderator approves in a trip or an event. When any of it changes, the post goes
 * back to her; the date, time, price and places may change without it.
 */
export function planReviewText(plan: Pick<PlanInput, 'route' | 'description'>): string {
  return JSON.stringify([plan.route.map((c) => c.trim()).filter(Boolean), plan.description.trim()]);
}

export function eventReviewText(
  event: Pick<EventInput, 'title' | 'description' | 'area' | 'meetingPoint'> &
    Pick<MaskanEvent, 'cardImage' | 'bannerImage'>,
): string {
  return JSON.stringify([
    ...[event.title, event.description, event.area, event.meetingPoint].map((s) => s.trim()),
    event.cardImage ?? null,
    event.bannerImage ?? null,
  ]);
}
