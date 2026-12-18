import 'server-only';
import sharp from 'sharp';
import type { IdCheck, IdRejectReason } from '@/types/admin';
import type { Member } from '@/types/member';
import { fileStorage, type UploadTarget } from '../storage';
import { adminStore } from '../store/admin';
import { memberStore } from '../store/members';

/**
 * ID and live selfie check. There is no ID service yet (decision D-6), so a person checks
 * every ID: her ID photo and selfie go to Maskan's private EU storage (D-7), a moderator
 * compares them in the admin console (each look is logged), and both pictures are deleted
 * 30 days after the decision (D-38). When the vendor arrives in Phase 3 the pictures go to
 * it instead, and only unclear matches reach a person.
 */

export const MAX_ID_PHOTO_BYTES = 10 * 1024 * 1024;
// Phones send JPEG from the camera; sharp reads these three.
const ID_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** Pictures are kept this long after the decision, for an appeal (D-38). */
export const ID_PHOTO_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type IdPicture = 'id' | 'selfie';

export interface PhotoInfo {
  type: string;
  size: number;
}

export type FileProblem = 'notImage' | 'tooLarge';

function fileProblem(file: PhotoInfo): FileProblem | null {
  if (!ID_PHOTO_TYPES.includes(file.type)) return 'notImage';
  if (file.size <= 0 || file.size > MAX_ID_PHOTO_BYTES) return 'tooLarge';
  return null;
}

/** Where her browser sends a picture, and where it is kept once checked. */
const incomingKey = (checkId: string, what: IdPicture) => `id-checks/${checkId}/incoming-${what}`;
export const idPictureKey = (checkId: string, what: IdPicture) =>
  `id-checks/${checkId}/${what}.jpg`;

/** Her latest check, if any. */
export async function latestCheck(memberId: string): Promise<IdCheck | undefined> {
  return (await adminStore().idChecks())
    .filter((c) => c.memberId === memberId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
}

/** What the ID check page shows her when she opens it. */
export type CheckState =
  | { kind: 'start' }
  | { kind: 'verified' }
  | { kind: 'waiting' }
  /** A moderator asked for a new selfie; her ID photo is kept. */
  | { kind: 'newSelfie'; checkId: string; message: string }
  | { kind: 'rejected'; reason: IdRejectReason; message: string; canAppeal: boolean }
  | { kind: 'appealed' };

export async function checkState(member: Member): Promise<CheckState> {
  if (member.tier !== 'pending') return { kind: 'verified' };
  const check = await latestCheck(member.id);
  if (!check) return { kind: 'start' };
  if (check.status === 'waiting') return { kind: check.appeal ? 'appealed' : 'waiting' };
  // A new selfie was asked so long ago that her ID photo is gone: she starts again.
  if (check.status === 'newSelfie' && !check.photosRemovedAt) {
    return { kind: 'newSelfie', checkId: check.id, message: check.message ?? '' };
  }
  if (check.status === 'rejected') {
    return {
      kind: 'rejected',
      reason: check.rejectReason ?? 'other',
      message: check.message ?? '',
      canAppeal: !check.appeal,
    };
  }
  return { kind: 'start' };
}

export type StartResult =
  | { ok: true; checkId: string; target: UploadTarget }
  | { ok: false; reason: FileProblem | 'notAllowed' };

/**
 * Step 1 for each picture: an address her browser sends it to. The ID photo starts a new
 * check; the selfie belongs to the check her ID photo started.
 */
export async function startIdUpload(
  member: Member,
  what: IdPicture,
  file: PhotoInfo,
  checkId?: string,
): Promise<StartResult> {
  const problem = fileProblem(file);
  if (problem) return { ok: false, reason: problem };
  const state = await checkState(member);
  if (state.kind === 'verified' || state.kind === 'waiting' || state.kind === 'appealed') {
    return { ok: false, reason: 'notAllowed' };
  }
  let id: string;
  if (what === 'id') {
    id = crypto.randomUUID();
  } else {
    if (!checkId || !UUID.test(checkId)) return { ok: false, reason: 'notAllowed' };
    // A new selfie for the check a moderator sent back, or the selfie of a new check.
    const existing = (await adminStore().idChecks()).find((c) => c.id === checkId);
    if (
      existing &&
      (existing.memberId !== member.id ||
        existing.status !== 'newSelfie' ||
        existing.photosRemovedAt)
    ) {
      return { ok: false, reason: 'notAllowed' };
    }
    id = checkId;
  }
  const target = await fileStorage().uploadTarget(incomingKey(id, what), file.type, file.size);
  return { ok: true, checkId: id, target };
}

/** Turns a phone picture upright, drops its metadata (place, device) and keeps a JPEG. */
async function keepPicture(checkId: string, what: IdPicture): Promise<boolean> {
  const storage = fileStorage();
  const incoming = incomingKey(checkId, what);
  try {
    const original = await storage.read(incoming, MAX_ID_PHOTO_BYTES);
    if (!original) return false;
    const clean = await sharp(original)
      .rotate()
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();
    await storage.write(idPictureKey(checkId, what), clean, 'image/jpeg');
    return true;
  } catch {
    return false;
  } finally {
    await storage.remove([incoming]);
  }
}

export type SubmitResult =
  { ok: true } | { ok: false; reason: 'notAllowed' | 'missing' | 'notImage' };

/**
 * Step 2, once both pictures are sent (or the new selfie a moderator asked for): the
 * check waits for a person, who decides within 24 hours.
 */
export async function submitIdCheck(
  member: Member,
  checkId: string,
  now: Date,
): Promise<SubmitResult> {
  if (!UUID.test(checkId)) return { ok: false, reason: 'missing' };
  const state = await checkState(member);
  const store = adminStore();
  const existing = (await store.idChecks()).find((c) => c.id === checkId);

  if (existing) {
    // Only a check sent back for a new selfie can be submitted again.
    if (
      existing.memberId !== member.id ||
      existing.status !== 'newSelfie' ||
      existing.photosRemovedAt
    ) {
      return { ok: false, reason: 'notAllowed' };
    }
    if (!(await keepPicture(checkId, 'selfie'))) return { ok: false, reason: 'notImage' };
    await store.saveIdCheck({
      ...existing,
      status: 'waiting',
      submittedAt: now.toISOString(),
      decidedBy: undefined,
      decidedAt: undefined,
      message: undefined,
    });
  } else {
    if (state.kind === 'verified' || state.kind === 'waiting' || state.kind === 'appealed') {
      return { ok: false, reason: 'notAllowed' };
    }
    const [id, selfie] = await Promise.all([
      keepPicture(checkId, 'id'),
      keepPicture(checkId, 'selfie'),
    ]);
    if (!id || !selfie) {
      await fileStorage().remove([idPictureKey(checkId, 'id'), idPictureKey(checkId, 'selfie')]);
      return { ok: false, reason: 'notImage' };
    }
    const before = await latestCheck(member.id);
    await store.saveIdCheck({
      id: checkId,
      memberId: member.id,
      reason: 'person',
      submittedAt: now.toISOString(),
      status: 'waiting',
      // A second try after a rejection shows as one on the moderator's list.
      rejections: before?.rejections ?? 0,
    });
  }
  await memberStore().update(member.id, { verification: 'pending' });
  return { ok: true };
}

export type AppealResult = { ok: true } | { ok: false; reason: 'notAllowed' | 'empty' };

/** Her one request for a second review of a rejection; a different moderator decides. */
export async function appealIdCheck(
  member: Member,
  text: string,
  now: Date,
): Promise<AppealResult> {
  if (!text.trim()) return { ok: false, reason: 'empty' };
  const check = await latestCheck(member.id);
  if (!check || check.status !== 'rejected' || check.appeal || member.tier !== 'pending') {
    return { ok: false, reason: 'notAllowed' };
  }
  await adminStore().saveIdCheck({
    ...check,
    status: 'waiting',
    appeal: text.trim().slice(0, 1000),
    firstDecidedBy: check.decidedBy,
    submittedAt: now.toISOString(),
    decidedBy: undefined,
    decidedAt: undefined,
  });
  await memberStore().update(member.id, { verification: 'pending' });
  return { ok: true };
}

/** Her ID photo or selfie, for a staff member who chose to look (the caller checks that). */
export async function readIdPicture(checkId: string, what: IdPicture): Promise<Buffer | null> {
  if (!UUID.test(checkId)) return null;
  const check = (await adminStore().idChecks()).find((c) => c.id === checkId);
  if (!check || check.photosRemovedAt) return null;
  return fileStorage().read(idPictureKey(checkId, what), MAX_ID_PHOTO_BYTES);
}

/**
 * Deletes the pictures of checks decided more than 30 days ago (D-38); only the result and
 * the date stay. A check waiting again (an appeal, a new selfie) keeps them. Run by the
 * hourly upkeep job.
 */
export async function removeOldIdPictures(now: Date): Promise<number> {
  const store = adminStore();
  const cutoff = now.getTime() - ID_PHOTO_DAYS * DAY_MS;
  const due = (await store.idChecks()).filter(
    (c) =>
      c.reason === 'person' &&
      !c.photosRemovedAt &&
      c.status !== 'waiting' &&
      c.decidedAt !== undefined &&
      Date.parse(c.decidedAt) <= cutoff,
  );
  for (const check of due) {
    await fileStorage().remove([idPictureKey(check.id, 'id'), idPictureKey(check.id, 'selfie')]);
    await store.saveIdCheck({ ...check, photosRemovedAt: now.toISOString() });
  }
  return due.length;
}
