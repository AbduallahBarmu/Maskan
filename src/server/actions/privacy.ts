'use server';

import { revalidatePath } from 'next/cache';
import { forgetSignIn } from '../services/auth';
import { deleteAccount, type DeleteResult } from '../services/privacy';
import { getCurrentMember } from '../services/session';

/** Deletes her account and ends the session. The page then shows the goodbye. */
export async function deleteAccountAction(): Promise<DeleteResult> {
  const member = await getCurrentMember();
  const result = await deleteAccount(member, new Date());
  if (result.ok) {
    // Ends every session (this one too), removes her password and frees her contact.
    await forgetSignIn(member.id);
    revalidatePath('/', 'layout');
  }
  return result;
}
