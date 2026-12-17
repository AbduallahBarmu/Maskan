'use server';

import {
  sendAppeal,
  submitIdPhoto,
  submitSelfie,
  type CheckOutcome,
  type IdPhotoResult,
  type PhotoInfo,
} from '../services/verification';

/**
 * Only the photo's name, size and type are sent while the check is a mock. In
 * Phase 3 the photo goes straight from her phone to the ID vendor, never to Maskan.
 */
export async function submitIdPhotoAction(photo: PhotoInfo): Promise<IdPhotoResult> {
  return submitIdPhoto(photo);
}

export async function submitSelfieAction(
  checkId: string,
  photo: PhotoInfo,
  womanReviewer: boolean,
): Promise<CheckOutcome | { status: 'error'; error: string }> {
  void womanReviewer;
  return submitSelfie(checkId, photo, new Date());
}

export async function sendAppealAction(note: string): Promise<{ ok: true }> {
  return sendAppeal(note);
}
