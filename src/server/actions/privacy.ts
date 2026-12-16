'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { SESSION_COOKIE } from '@/lib/session';
import { mockLatency } from '../mock/latency';
import { deleteAccount, type DeleteResult } from '../services/privacy';
import { getCurrentMember } from '../services/session';

/** Deletes her account and ends the session. The page then shows the goodbye. */
export async function deleteAccountAction(): Promise<DeleteResult> {
  await mockLatency();
  const result = await deleteAccount(await getCurrentMember(), new Date());
  if (result.ok) {
    (await cookies()).delete(SESSION_COOKIE);
    revalidatePath('/', 'layout');
  }
  return result;
}
