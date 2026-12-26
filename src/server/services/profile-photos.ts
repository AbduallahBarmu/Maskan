import 'server-only';
import { can } from '@/lib/permissions';
import type { Member } from '@/types/member';
import { fileStorage, type UploadTarget } from '../storage';
import { memberStore } from '../store/members';
import {
  keepCleanPicture,
  MAX_PICTURE_BYTES,
  pictureProblem,
  UUID,
  type FileProblem,
  type PhotoInfo,
} from './pictures';

/**
 * Her profile photo, in private storage. Only verified women see it, and she and staff
 * (D-15: visitors and new members see her initial). Its address changes with each new
 * photo, so an old address stops working once she replaces it.
 */

/** Square, this many pixels a side: enough for the largest avatar on a sharp screen. */
const PHOTO_SIDE = 512;

const incoming = (memberId: string, id: string) => `profile-photos/${memberId}/incoming-${id}`;
const storageKey = (memberId: string, id: string) => `profile-photos/${memberId}/${id}.jpg`;
/** What the app shows as her photo: served by /api/profile-photos. */
export const profilePhotoSrc = (memberId: string, id: string) =>
  `/api/profile-photos/${memberId}/${id}`;

/** The photo id in her current photo's address, when it is one she uploaded. */
function uploadedId(member: Pick<Member, 'id' | 'photo'>): string | null {
  const prefix = `/api/profile-photos/${member.id}/`;
  const id = member.photo?.startsWith(prefix) ? member.photo.slice(prefix.length) : '';
  return UUID.test(id) ? id : null;
}

export type PhotoUpload =
  { ok: true; id: string; target: UploadTarget } | { ok: false; reason: FileProblem };

/** Step 1: an address her browser sends the photo to. */
export async function startProfilePhoto(member: Member, file: PhotoInfo): Promise<PhotoUpload> {
  const problem = pictureProblem(file);
  if (problem) return { ok: false, reason: problem };
  const id = crypto.randomUUID();
  const target = await fileStorage().uploadTarget(incoming(member.id, id), file.type, file.size);
  return { ok: true, id, target };
}

/** Step 2, when she saves her profile: the photo is cleaned and replaces the old one. */
export async function saveProfilePhoto(member: Member, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const kept = await keepCleanPicture(incoming(member.id, id), storageKey(member.id, id), {
    side: PHOTO_SIDE,
    square: true,
  });
  if (!kept) return false;
  const old = uploadedId(member);
  await memberStore().update(member.id, { photo: profilePhotoSrc(member.id, id) });
  if (old) await fileStorage().remove([storageKey(member.id, old)]);
  return true;
}

/** When her account is deleted, her photo goes with it. */
export async function removeProfilePhoto(member: Member): Promise<void> {
  const old = uploadedId(member);
  if (old) await fileStorage().remove([storageKey(member.id, old)]);
}

/** Who may see other members' uploaded photos: verified women and staff. */
export function maySeeProfilePhotos(viewer: Member | null): boolean {
  return viewer !== null && (can(viewer.roles, 'staff') || viewer.tier !== 'pending');
}

/**
 * Her photo for whoever asks, or null: verified women, she herself and staff see it, and
 * only at its current address.
 */
export async function readProfilePhoto(
  memberId: string,
  id: string,
  viewer: Member | null,
): Promise<Buffer | null> {
  if (!viewer || !UUID.test(id)) return null;
  const allowed = viewer.id === memberId || maySeeProfilePhotos(viewer);
  if (!allowed) return null;
  const member = await memberStore().get(memberId);
  if (!member || member.deletedAt || uploadedId(member) !== id) return null;
  return fileStorage().read(storageKey(memberId, id), MAX_PICTURE_BYTES);
}
