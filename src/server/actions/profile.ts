'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import { updateProfile, type ProfileUpdate, type UpdateProfileResult } from '../services/members';
import { getCurrentMember } from '../services/session';

/** Saves the signed-in member's profile. The member is read on the server, never sent. */
export async function saveProfileAction(update: ProfileUpdate): Promise<UpdateProfileResult> {
  const member = await getCurrentMember();
  const result = await updateProfile(member.id, update, new Date());
  if (result.ok) {
    revalidatePath(routes.account);
    revalidatePath(routes.accountProfile);
    revalidatePath(routes.home);
    revalidatePath(routes.member(member.id));
  }
  return result;
}

/** Sign-up step 6: the new member's profile, saved to her account as Edit profile does. */
export async function setupProfileAction(update: ProfileUpdate): Promise<UpdateProfileResult> {
  return saveProfileAction(update);
}
