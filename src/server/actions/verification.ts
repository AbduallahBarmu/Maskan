'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import { getCurrentMember } from '../services/session';
import {
  appealIdCheck,
  startIdUpload,
  submitIdCheck,
  type AppealResult,
  type IdPicture,
  type StartResult,
  type SubmitResult,
} from '../services/verification';

/** Where her browser sends one picture. She is read on the server, never sent. */
export async function startIdUploadAction(
  what: IdPicture,
  file: { type: string; size: number },
  checkId?: string,
): Promise<StartResult> {
  const member = await getCurrentMember();
  return startIdUpload(
    member,
    what === 'selfie' ? 'selfie' : 'id',
    { type: String(file.type), size: Number(file.size) },
    checkId,
  );
}

/** Both pictures are sent: the check waits for a person. */
export async function submitIdCheckAction(checkId: string): Promise<SubmitResult> {
  const member = await getCurrentMember();
  const result = await submitIdCheck(member, String(checkId), new Date());
  if (result.ok) revalidatePath(routes.accountVerification);
  return result;
}

export async function appealIdCheckAction(text: string): Promise<AppealResult> {
  const member = await getCurrentMember();
  const result = await appealIdCheck(member, String(text), new Date());
  if (result.ok) revalidatePath(routes.accountVerification);
  return result;
}
