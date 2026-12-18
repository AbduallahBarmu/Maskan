import 'server-only';
import sharp from 'sharp';
import { isStaff } from '@/lib/account-rules';
import {
  MAX_LISTING_PHOTOS,
  MAX_PHOTO_BYTES,
  MAX_PHOTO_SIDE,
  PHOTO_SIZES,
  photoKey,
  photoProblem,
  type PhotoProblem,
  type PhotoSize,
} from '@/lib/photo-rules';
import type { Member } from '@/types/member';
import { fileStorage, type UploadTarget } from '../storage';
import { listingStore, type StoredPhoto } from '../store/listings';
import { getHostListing } from './hosting';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Where an upload waits before it is checked. Never served; storage deletes it after a day. */
const incomingKey = (listingId: string, uploadId: string) => `incoming/${listingId}/${uploadId}`;

/** A listing she may add photos to: hers, and not waiting for a moderator. */
async function editable(hostId: string, listingId: string) {
  const listing = await getHostListing(hostId, listingId);
  return listing && listing.state !== 'underReview' ? listing : null;
}

export type StartUpload =
  | { ok: true; uploadId: string; target: UploadTarget }
  | { ok: false; reason: PhotoProblem | 'notAllowed' };

/** Step 1: checks the file she picked and gives her browser a private address for it. */
export async function startPhotoUpload(
  hostId: string,
  listingId: string,
  file: { type: string; size: number },
): Promise<StartUpload> {
  const listing = await editable(hostId, listingId);
  if (!listing) return { ok: false, reason: 'notAllowed' };
  const problem = photoProblem(file, listing.draft.photos.length);
  if (problem) return { ok: false, reason: problem };
  const uploadId = crypto.randomUUID();
  const target = await fileStorage().uploadTarget(
    incomingKey(listingId, uploadId),
    file.type,
    file.size,
  );
  return { ok: true, uploadId, target };
}

export type FinishUpload =
  | { ok: true; photoId: string }
  | { ok: false; reason: 'notAllowed' | 'missing' | 'notImage' | 'tooMany' };

/**
 * Step 2, once her browser has sent the file: reads it as an image, turns it upright,
 * drops its metadata (a phone photo can carry the home's GPS position) and keeps three
 * sizes as WebP. The original is deleted. The photo joins the end of her draft, pending.
 */
export async function finishPhotoUpload(
  hostId: string,
  listingId: string,
  uploadId: string,
): Promise<FinishUpload> {
  if (!UUID.test(uploadId)) return { ok: false, reason: 'missing' };
  const listing = await editable(hostId, listingId);
  if (!listing) return { ok: false, reason: 'notAllowed' };
  const storage = fileStorage();
  const incoming = incomingKey(listingId, uploadId);
  try {
    if (listing.draft.photos.length >= MAX_LISTING_PHOTOS) return { ok: false, reason: 'tooMany' };
    const original = await storage.read(incoming, MAX_PHOTO_BYTES);
    if (!original) return { ok: false, reason: 'missing' };
    const sizes = await resize(original);
    if (!sizes) return { ok: false, reason: 'notImage' };
    const photoId = crypto.randomUUID();
    const folder = `listings/${listingId}/${photoId}`;
    await Promise.all(
      sizes.map(([size, body]) =>
        storage.write(photoKey(listingId, photoId, size), body, 'image/webp'),
      ),
    );
    await listingStore().addPhoto(listingId, { id: photoId, storageKey: folder });
    // The server's draft gets it at once, so a photo is never lost if she leaves now.
    const latest = (await listingStore().get(listingId))?.host.draft ?? listing.draft;
    await listingStore().update(listingId, {
      draft: { ...latest, photos: [...latest.photos, photoId] },
    });
    return { ok: true, photoId };
  } finally {
    await storage.remove([incoming]);
  }
}

/** The three sizes as WebP, or null when it is not a JPEG, PNG or WebP image we can use. */
async function resize(original: Buffer): Promise<Array<[PhotoSize, Buffer]> | null> {
  try {
    const meta = await sharp(original).metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) return null;
    if (!meta.width || !meta.height) return null;
    if (meta.width > MAX_PHOTO_SIDE || meta.height > MAX_PHOTO_SIDE) return null;
    return await Promise.all(
      (Object.entries(PHOTO_SIZES) as Array<[PhotoSize, number]>).map(
        async ([size, width]): Promise<[PhotoSize, Buffer]> => [
          size,
          // sharp keeps no metadata unless asked: no GPS, camera or date leaves this step.
          await sharp(original)
            .rotate()
            .resize({ width, withoutEnlargement: true })
            .webp({ quality: 80 })
            .toBuffer(),
        ],
      ),
    );
  } catch {
    return null;
  }
}

/** Deletes a photo's files: every size of it. */
async function removeFiles(storageKeys: readonly string[]): Promise<void> {
  const keys = storageKeys
    .filter((key) => !key.startsWith('/'))
    .flatMap((folder) => {
      const [, listingId, photoId] = folder.split('/');
      return (Object.keys(PHOTO_SIZES) as PhotoSize[]).map((size) =>
        photoKey(listingId, photoId, size),
      );
    });
  if (keys.length > 0) await fileStorage().remove(keys);
}

/**
 * She removed a photo. A pending one is deleted at once; an approved one stays on the live
 * listing until a moderator approves her changes.
 */
export async function deletePhoto(
  hostId: string,
  listingId: string,
  photoId: string,
): Promise<{ ok: boolean }> {
  const listing = await editable(hostId, listingId);
  if (!listing) return { ok: false };
  await listingStore().update(listingId, {
    draft: { ...listing.draft, photos: listing.draft.photos.filter((p) => p !== photoId) },
  });
  const photo = await listingStore().photo(photoId);
  if (photo && photo.listingId === listingId && photo.status !== 'approved') {
    await listingStore().removePhoto(photoId);
    await removeFiles([photo.storageKey]);
  }
  return { ok: true };
}

/** After an approval: the files of photos she had removed. */
export async function removeDroppedPhotos(dropped: { droppedPhotos: string[] }): Promise<void> {
  await removeFiles(dropped.droppedPhotos);
}

/** The ids of a listing's stored photos, for the editor. */
export async function storedPhotoIds(listingId: string): Promise<string[]> {
  return (await listingStore().photos(listingId)).map((p) => p.id);
}

/**
 * Who may see a photo. Approved photos of a listing that still exists are public, like the
 * listing page. Pending ones only for its host and staff.
 */
export async function mayView(photo: StoredPhoto, viewer: Member | null): Promise<boolean> {
  const record = await listingStore().get(photo.listingId);
  if (!record) return false;
  if (photo.status === 'approved' && !record.removed) return true;
  if (!viewer) return false;
  return viewer.id === record.host.hostId || isStaff(viewer.roles);
}

/** One size of a photo, for the photo route; null when missing or not hers to see. */
export async function readPhoto(
  photoId: string,
  size: PhotoSize,
  viewer: Member | null,
): Promise<{ body: Buffer; public: boolean } | null> {
  if (!UUID.test(photoId)) return null;
  const photo = await listingStore().photo(photoId);
  if (!photo || photo.storageKey.startsWith('/') || !(await mayView(photo, viewer))) return null;
  const body = await fileStorage().read(photoKey(photo.listingId, photo.id, size), MAX_PHOTO_BYTES);
  return body && { body, public: photo.status === 'approved' };
}
