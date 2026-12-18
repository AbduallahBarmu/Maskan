'use server';

import {
  deletePhoto,
  finishPhotoUpload,
  startPhotoUpload,
  type FinishUpload,
  type StartUpload,
} from '../services/photos';
import { getHostingMember } from '../services/session';

/** The host is read on the server, never sent: she can only add to her own listings. */
export async function startPhotoUploadAction(
  listingId: string,
  file: { type: string; size: number },
): Promise<StartUpload> {
  const host = await getHostingMember();
  return startPhotoUpload(host.id, listingId, { type: String(file.type), size: Number(file.size) });
}

export async function finishPhotoUploadAction(
  listingId: string,
  uploadId: string,
): Promise<FinishUpload> {
  return finishPhotoUpload((await getHostingMember()).id, listingId, uploadId);
}

export async function deletePhotoAction(
  listingId: string,
  photoId: string,
): Promise<{ ok: boolean }> {
  return deletePhoto((await getHostingMember()).id, listingId, photoId);
}
