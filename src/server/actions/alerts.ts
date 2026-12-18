'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import { askToBeTold, markAlertSeen, stopAlert, type AlertResult } from '../services/alerts';
import { getCurrentMember } from '../services/session';
import type { AlertKind } from '../store/alerts';

const KINDS: AlertKind[] = ['stay', 'event'];

/** "Tell me when one is added". Who she is is read on the server. */
export async function tellMeAction(kind: AlertKind, city: string): Promise<AlertResult> {
  if (!KINDS.includes(kind)) throw new Error('Unknown alert');
  const member = await getCurrentMember();
  const result = await askToBeTold(member.id, kind, city, new Date());
  revalidatePath(routes.account);
  return result;
}

export async function stopAlertAction(kind: AlertKind, city: string): Promise<void> {
  if (!KINDS.includes(kind)) throw new Error('Unknown alert');
  const member = await getCurrentMember();
  await stopAlert(member.id, kind, city);
  revalidatePath(routes.account);
}

/** "See them": what is new becomes seen, then she goes to the Stays or Events page. */
export async function seeAlertAction(kind: AlertKind, city: string): Promise<never> {
  if (!KINDS.includes(kind)) throw new Error('Unknown alert');
  const member = await getCurrentMember();
  await markAlertSeen(member.id, kind, city, new Date());
  revalidatePath(routes.account);
  redirect(kind === 'stay' ? `${routes.search}?${new URLSearchParams({ city })}` : routes.events);
}
