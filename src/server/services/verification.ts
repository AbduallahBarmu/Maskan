import 'server-only';
import { MOCK_ID_FILE_HINTS } from '@/lib/mock-mode';

/**
 * ID and live selfie check. Mock until Phase 3, when it calls the vendor (Veriff or
 * Sumsub, decision D-6). The vendor keeps the images; Maskan stores only the decision.
 */

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export interface PhotoInfo {
  fileName: string;
  size: number;
  type: string;
}

export type IdPhotoResult =
  { ok: true; checkId: string } | { ok: false; error: 'unreadable' | 'notImage' | 'tooLarge' };

const idChecks = new Map<string, { fileName: string }>();

export async function submitIdPhoto(photo: PhotoInfo): Promise<IdPhotoResult> {
  if (!photo.type.startsWith('image/')) return { ok: false, error: 'notImage' };
  if (photo.size > MAX_PHOTO_BYTES) return { ok: false, error: 'tooLarge' };
  if (photo.fileName.toLowerCase().includes(MOCK_ID_FILE_HINTS.unreadable)) {
    return { ok: false, error: 'unreadable' };
  }
  const checkId = crypto.randomUUID();
  idChecks.set(checkId, { fileName: photo.fileName.toLowerCase() });
  return { ok: true, checkId };
}

export type RejectionReason = 'expired' | 'mismatch';

export type CheckOutcome =
  | { status: 'verified'; checkedOn: string }
  | { status: 'pending' }
  | { status: 'rejected'; reason: RejectionReason };

/**
 * Matches the live selfie to the ID. The mock returns the outcome only: it does not
 * change the sample member's tier, because every visitor shares her until sign-in
 * exists. Phase 3 stores the decision and updates the tier.
 */
export async function submitSelfie(
  checkId: string,
  photo: PhotoInfo,
  now: Date,
): Promise<CheckOutcome | { status: 'error'; error: 'notImage' | 'tooLarge' | 'noIdPhoto' }> {
  if (!photo.type.startsWith('image/')) return { status: 'error', error: 'notImage' };
  if (photo.size > MAX_PHOTO_BYTES) return { status: 'error', error: 'tooLarge' };
  const idCheck = idChecks.get(checkId);
  if (!idCheck) return { status: 'error', error: 'noIdPhoto' };

  if (idCheck.fileName.includes(MOCK_ID_FILE_HINTS.rejected)) {
    return { status: 'rejected', reason: 'expired' };
  }
  if (idCheck.fileName.includes(MOCK_ID_FILE_HINTS.pending)) return { status: 'pending' };
  return { status: 'verified', checkedOn: now.toISOString().slice(0, 10) };
}

/** One appeal goes to a different reviewer. Mock: accepted, nothing stored. */
export async function sendAppeal(note: string): Promise<{ ok: true }> {
  void note;
  return { ok: true };
}
