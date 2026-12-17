'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import type { EventInput } from '@/types/event';
import { mockLatency } from '../mock/latency';
import {
  answerRsvp,
  cancelEvent,
  cancelRsvp,
  checkIn,
  confirmStillComing,
  createEvent,
  editEvent,
  finishEvent,
  rsvp,
  type CreateResult,
  type EditEventResult,
  type EventChange,
  type RsvpResult,
} from '../services/events';
import { getActingMember, getCurrentMember } from '../services/session';

/** Each service checks she may act on the event; the member is always read on the server. */

function refresh(id: string) {
  revalidatePath(routes.events);
  revalidatePath(routes.event(id));
  revalidatePath(routes.eventAttendees(id));
  revalidatePath(routes.messages);
}

export async function rsvpAction(id: string): Promise<RsvpResult> {
  await mockLatency();
  const result = await rsvp(await getActingMember(), id, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function cancelRsvpAction(id: string): Promise<EventChange> {
  await mockLatency();
  const me = await getCurrentMember();
  const result = await cancelRsvp(me.id, id, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function answerRsvpAction(
  id: string,
  memberId: string,
  answer: 'accept' | 'decline',
): Promise<EventChange> {
  await mockLatency();
  const me = await getCurrentMember();
  const result = await answerRsvp(me.id, id, memberId, answer, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function createEventAction(input: EventInput): Promise<CreateResult> {
  await mockLatency(900);
  const result = await createEvent(await getActingMember(), input, new Date());
  if (result.ok) refresh(result.id);
  return result;
}

export async function editEventAction(id: string, input: EventInput): Promise<EditEventResult> {
  await mockLatency();
  const result = await editEvent((await getActingMember()).id, id, input, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function stillComingAction(id: string): Promise<EventChange> {
  await mockLatency(300);
  const result = await confirmStillComing((await getCurrentMember()).id, id);
  if (result.ok) refresh(id);
  return result;
}

export async function cancelEventAction(id: string): Promise<EventChange> {
  await mockLatency();
  const me = await getCurrentMember();
  const result = await cancelEvent(me.id, id, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function checkInAction(
  id: string,
  memberId: string,
  arrived: boolean,
): Promise<EventChange> {
  const me = await getCurrentMember();
  const result = await checkIn(me.id, id, memberId, arrived, new Date());
  if (result.ok) revalidatePath(routes.eventAttendees(id));
  return result;
}

export async function finishEventAction(id: string): Promise<EventChange> {
  await mockLatency();
  const me = await getCurrentMember();
  const result = await finishEvent(me.id, id, new Date());
  if (result.ok) refresh(id);
  return result;
}
