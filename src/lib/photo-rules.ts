/**
 * Listing photos (decision D-7): uploaded straight to private storage, then resized on
 * the server into the sizes below. Originals are never kept, and nothing she uploads is
 * kept with its metadata (a phone photo can carry the home's GPS position).
 */

/** What she can upload. HEIC is left out: browsers send phone photos as JPEG. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_LISTING_PHOTOS = 20;
/** Larger than this on either side is not a photo we can use. */
export const MAX_PHOTO_SIDE = 12_000;

/** Widths kept for each photo, in pixels; never enlarged. */
export const PHOTO_SIZES = { thumb: 400, card: 800, large: 1600 } as const;
export type PhotoSize = keyof typeof PHOTO_SIZES;

export function isPhotoSize(size: string): size is PhotoSize {
  return Object.hasOwn(PHOTO_SIZES, size);
}

export type PhotoProblem = 'type' | 'tooLarge' | 'empty' | 'tooMany';

/** Checks a file before it is sent. The server checks again, and reads the image itself. */
export function photoProblem(
  file: { type: string; size: number },
  alreadyThere: number,
): PhotoProblem | null {
  if (alreadyThere >= MAX_LISTING_PHOTOS) return 'tooMany';
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return 'type';
  if (file.size <= 0) return 'empty';
  if (file.size > MAX_PHOTO_BYTES) return 'tooLarge';
  return null;
}

/** Where a stored photo is served from. Sample photos are site files and keep their path. */
export function photoSrc(photo: { id: string; storageKey: string }, size: PhotoSize): string {
  return photo.storageKey.startsWith('/') ? photo.storageKey : `/api/photos/${photo.id}/${size}`;
}

/** The stored file for one size of a photo. */
export function photoKey(listingId: string, photoId: string, size: PhotoSize): string {
  return `listings/${listingId}/${photoId}/${size}.webp`;
}
