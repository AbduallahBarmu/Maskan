'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import { setSaved, type SaveResult } from '../services/saved';
import { getCurrentMember } from '../services/session';

/** Saves or unsaves a stay for the signed-in member. Who she is is read on the server. */
export async function setSavedAction(listingId: string, saved: boolean): Promise<SaveResult> {
  const member = await getCurrentMember();
  const result = await setSaved(member.id, listingId, saved);
  revalidatePath(routes.account);
  return result;
}
