'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import { mockLatency } from '../mock/latency';
import { validateProfile } from '@/lib/profile-rules';
import { updateProfile, type ProfileUpdate, type UpdateProfileResult } from '../services/members';
import { getCurrentMember } from '../services/session';

/** Saves the signed-in member's profile. The member is read on the server, never sent. */
export async function saveProfileAction(update: ProfileUpdate): Promise<UpdateProfileResult> {
  await mockLatency();
  const member = await getCurrentMember();
  const result = await updateProfile(member.id, update, new Date());
  if (result.ok) {
    revalidatePath(routes.account);
    revalidatePath(routes.accountProfile);
    revalidatePath(routes.memberHome);
    revalidatePath(routes.member(member.id));
  }
  return result;
}

/**
 * Sign-up step 6. Checked on the server but not stored: until sign-in exists the new
 * account is not a real member, and every visitor shares the sample member.
 * TODO(Phase 2): save to the new account.
 */
export async function setupProfileAction(update: ProfileUpdate): Promise<UpdateProfileResult> {
  await mockLatency();
  const errors = validateProfile(update, new Date());
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true };
}
