'use server';

import { revalidatePath } from 'next/cache';
import type { BookingRequestInput } from '@/lib/booking-rules';
import { routes } from '@/lib/routes';
import { shareNewStay } from '../services/safety';
import { getActingMember, getCurrentMember } from '../services/session';
import {
  answerQuestion,
  book,
  cancel,
  markArrived,
  withdraw,
  type BookResult,
  type StayChange,
} from '../services/stays';

/**
 * Server Actions are public endpoints: the member is always read on the server, and
 * each service checks the stay is hers and that the change is allowed now.
 */

function refresh(stayId: string) {
  revalidatePath(routes.myStays);
  revalidatePath(routes.stay(stayId));
}

/** Request to book, or book at once for an instant-book listing. */
export async function bookAction(input: BookingRequestInput): Promise<BookResult> {
  const member = await getActingMember('traveler');
  const result = await book(member, input, new Date());
  if (result.ok) {
    if (input.shareWithContacts) await shareNewStay(member.id, result.stayId, new Date());
    refresh(result.stayId);
  }
  return result;
}

export async function withdrawAction(stayId: string): Promise<StayChange> {
  const member = await getCurrentMember('traveler');
  const result = await withdraw(member.id, stayId, new Date());
  if (result.ok) refresh(stayId);
  return result;
}

export async function answerQuestionAction(stayId: string, answer: string) {
  const member = await getCurrentMember('traveler');
  const result = await answerQuestion(member.id, stayId, answer, new Date());
  if (result.ok) refresh(stayId);
  return result;
}

export async function cancelAction(stayId: string, note: string): Promise<StayChange> {
  const member = await getCurrentMember('traveler');
  const result = await cancel(member.id, stayId, note, new Date());
  if (result.ok) refresh(stayId);
  return result;
}

export async function arrivedAction(stayId: string): Promise<StayChange> {
  const member = await getCurrentMember('traveler');
  const result = await markArrived(member.id, stayId, new Date());
  if (result.ok) refresh(stayId);
  return result;
}
