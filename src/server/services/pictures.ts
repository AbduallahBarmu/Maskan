import 'server-only';
import sharp from 'sharp';
import { fileStorage } from '../storage';

/**
 * Pictures members send that stay private: ID checks, report screenshots and profile
 * photos. Each goes first to an "incoming" key her browser uploads to, then is turned
 * upright, stripped of its metadata (place, device) and kept as a JPEG.
 */

export const MAX_PICTURE_BYTES = 10 * 1024 * 1024;
// Phones send JPEG from the camera; sharp reads these three.
const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface PhotoInfo {
  type: string;
  size: number;
}

export type FileProblem = 'notImage' | 'tooLarge';

export function pictureProblem(file: PhotoInfo): FileProblem | null {
  if (!PICTURE_TYPES.includes(file.type)) return 'notImage';
  if (file.size <= 0 || file.size > MAX_PICTURE_BYTES) return 'tooLarge';
  return null;
}

/**
 * Cleans the upload at `incoming` into a JPEG at `kept`, at most `side` pixels wide or high,
 * square-cropped when `square`, or cropped to exactly `crop`. The upload is removed either way. False when it was missing
 * or not a picture sharp can read.
 */
export async function keepCleanPicture(
  incoming: string,
  kept: string,
  {
    side = 2000,
    square = false,
    crop = square ? { width: side, height: side } : undefined,
  }: { side?: number; square?: boolean; crop?: { width: number; height: number } } = {},
): Promise<boolean> {
  const storage = fileStorage();
  try {
    const original = await storage.read(incoming, MAX_PICTURE_BYTES);
    if (!original) return false;
    const clean = await sharp(original)
      .rotate()
      .resize(
        crop
          ? { ...crop, fit: 'cover' }
          : { width: side, height: side, fit: 'inside', withoutEnlargement: true },
      )
      .jpeg({ quality: 88 })
      .toBuffer();
    await storage.write(kept, clean, 'image/jpeg');
    return true;
  } catch {
    return false;
  } finally {
    await storage.remove([incoming]);
  }
}
