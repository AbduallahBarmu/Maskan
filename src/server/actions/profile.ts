'use server';

import { revalidatePath } from 'next/cache';
import type { AccountMode } from '@/lib/account-rules';
import { routes } from '@/lib/routes';
import { getAccountSides } from '../services/account';
import {
  setMode,
  updateProfile,
  type ProfileUpdate,
  type UpdateProfileResult,
} from '../services/members';
import { startProfilePhoto, type PhotoUpload } from '../services/profile-photos';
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

/** Step 1 of a new photo: where her browser sends it. It is kept when she saves. */
export async function startProfilePhotoAction(file: {
  type: string;
  size: number;
}): Promise<PhotoUpload> {
  const member = await getCurrentMember();
  return startProfilePhoto(member, { type: String(file.type), size: Number(file.size) });
}

/** Sign-up step 6: the new member's profile, saved to her account as Edit profile does. */
export async function setupProfileAction(update: ProfileUpdate): Promise<UpdateProfileResult> {
  return saveProfileAction(update);
}

/** Her account page's mode chips: saved with her account, then the page leads with it. */
export async function setModeAction(mode: string): Promise<boolean> {
  const member = await getCurrentMember();
  // Only a side she has: a traveler cannot lead with hosting.
  const { sides } = await getAccountSides(member);
  if (!sides.includes(mode as AccountMode)) return false;
  const saved = await setMode(member.id, mode);
  if (saved) revalidatePath(routes.account);
  return saved;
}
