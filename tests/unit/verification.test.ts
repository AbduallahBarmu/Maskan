import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import { decideIdCheck } from '@/server/services/admin/verifications';
import {
  appealIdCheck,
  checkState,
  idPictureKey,
  readIdPicture,
  removeOldIdPictures,
  startIdUpload,
  submitIdCheck,
  type IdPicture,
} from '@/server/services/verification';
import { fileStorage, setFileStorage } from '@/server/storage';
import { localStorage, readTicket } from '@/server/storage/local';
import { adminStore } from '@/server/store/admin';
import { memberStore, memoryMemberStore, setMemberStore } from '@/server/store/members';
import type { StaffMember } from '@/types/admin';
import type { Member } from '@/types/member';

const DAY = 86_400_000;
const now = new Date('2026-12-18T10:00:00Z');
const elif: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
  dutyUntil: '22:00',
};
const nadia: StaffMember = {
  id: 'staff-admin',
  name: 'Nadia K.',
  role: 'supervisor',
  dutyUntil: '17:00',
};
let dir: string;

/** New members, not verified yet. */
const layla = members.find((m) => m.id === 'member-layla')!;
const newcomers = ['member-amina', 'member-huda', 'member-mona', 'member-sara2'].map((id) => ({
  ...layla,
  id,
  firstName: id.slice(7),
  tier: 'pending' as const,
  verification: 'none' as const,
}));

beforeAll(async () => {
  process.env.BETTER_AUTH_SECRET ??= 'unit-test-secret-0000000000000000000000';
  setMemberStore(memoryMemberStore([...members, ...newcomers]));
  dir = await mkdtemp(path.join(tmpdir(), 'maskan-ids-'));
  setFileStorage(localStorage(dir));
});
afterAll(async () => {
  setFileStorage(undefined);
  await rm(dir, { recursive: true, force: true });
});

const newMember = async (id: string) => (await memberStore().get(id))!;

/** A phone photo that carries its GPS position. */
const phonePhoto = () =>
  sharp({ create: { width: 1200, height: 800, channels: 3, background: '#c8b49a' } })
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '41/1 0/1 0/1' } })
    .jpeg()
    .toBuffer();

/** What her browser does with the address it was given. */
async function send(member: Member, what: IdPicture, body: Buffer, checkId?: string) {
  const start = await startIdUpload(
    member,
    what,
    { type: 'image/jpeg', size: body.length },
    checkId,
  );
  if (!start.ok) throw new Error(start.reason);
  const ticket = readTicket(start.target.url.split('/').pop()!, new Date());
  await fileStorage().write(ticket!.key, body, 'image/jpeg');
  return start.checkId;
}

async function sendBoth(member: Member) {
  const checkId = await send(member, 'id', await phonePhoto());
  await send(member, 'selfie', await phonePhoto(), checkId);
  return checkId;
}

const fresh = async (id: string) => (await memberStore().get(id))!;

describe('the ID check, by a person until there is an ID service', () => {
  it('refuses files that are not photos or are too large', async () => {
    const amina = await newMember('member-amina');
    expect(await startIdUpload(amina, 'id', { type: 'application/pdf', size: 100 })).toEqual({
      ok: false,
      reason: 'notImage',
    });
    expect(
      await startIdUpload(amina, 'id', { type: 'image/jpeg', size: 20 * 1024 * 1024 }),
    ).toEqual({ ok: false, reason: 'tooLarge' });
  });

  it('keeps both pictures without their metadata and puts the check in the queue', async () => {
    const amina = await newMember('member-amina');
    const checkId = await sendBoth(amina);
    expect(await submitIdCheck(amina, checkId, now)).toEqual({ ok: true });

    const check = (await adminStore().idChecks()).find((c) => c.id === checkId);
    expect(check).toMatchObject({ memberId: amina.id, reason: 'person', status: 'waiting' });
    expect(check?.faceMatch).toBeUndefined();
    expect((await fresh(amina.id)).verification).toBe('pending');
    expect(await checkState(await fresh(amina.id))).toEqual({ kind: 'waiting' });

    const kept = await readIdPicture(checkId, 'id');
    expect(kept).not.toBeNull();
    expect((await sharp(kept!).metadata()).exif).toBeUndefined();
    // The uploads themselves are gone: only the cleaned pictures stay.
    const files = await readdir(path.join(dir, 'id-checks', checkId));
    expect(files.sort()).toEqual(['id.jpg', 'selfie.jpg']);

    // She cannot send a second check while one waits.
    expect(
      await startIdUpload(await fresh(amina.id), 'id', { type: 'image/jpeg', size: 10 }),
    ).toEqual({ ok: false, reason: 'notAllowed' });
  });

  it('a check with a missing selfie is refused and keeps nothing', async () => {
    const huda = await newMember('member-huda');
    const checkId = await send(huda, 'id', await phonePhoto());
    expect(await submitIdCheck(huda, checkId, now)).toEqual({ ok: false, reason: 'notImage' });
    expect(await readIdPicture(checkId, 'id')).toBeNull();
    expect((await adminStore().idChecks()).some((c) => c.id === checkId)).toBe(false);
  });

  it('approving makes her verified', async () => {
    const check = (await adminStore().idChecks()).find((c) => c.memberId === 'member-amina')!;
    expect(await decideIdCheck(elif, check.id, { kind: 'approve' }, now)).toEqual({ ok: true });
    const amina = await fresh('member-amina');
    expect(amina.tier).toBe('verified');
    expect(amina.verification).toBe('verified');
    expect(await checkState(amina)).toEqual({ kind: 'verified' });
  });

  it('a new selfie goes back to the same check; the ID photo is kept', async () => {
    const mona = await newMember('member-mona');
    const checkId = await sendBoth(mona);
    await submitIdCheck(mona, checkId, now);
    const message = 'Please take it again in good light.';
    await decideIdCheck(elif, checkId, { kind: 'newSelfie', message }, now);
    expect(await checkState(await fresh(mona.id))).toEqual({ kind: 'newSelfie', checkId, message });
    await send(await fresh(mona.id), 'selfie', await phonePhoto(), checkId);
    expect(await submitIdCheck(await fresh(mona.id), checkId, now)).toEqual({ ok: true });
    const check = (await adminStore().idChecks()).find((c) => c.id === checkId);
    expect(check?.status).toBe('waiting');
    expect(await readIdPicture(checkId, 'id')).not.toBeNull();
  });

  it('after a rejection she may ask once for a second review, by someone else', async () => {
    const sara = await newMember('member-sara2');
    const checkId = await sendBoth(sara);
    await submitIdCheck(sara, checkId, now);
    await decideIdCheck(
      elif,
      checkId,
      { kind: 'reject', reason: 'face', message: 'The faces do not match.' },
      now,
    );
    expect(await checkState(await fresh(sara.id))).toEqual({
      kind: 'rejected',
      reason: 'face',
      message: 'The faces do not match.',
      canAppeal: true,
    });
    expect(await appealIdCheck(await fresh(sara.id), ' ', now)).toEqual({
      ok: false,
      reason: 'empty',
    });
    expect(await appealIdCheck(await fresh(sara.id), 'It is me, with new glasses.', now)).toEqual({
      ok: true,
    });
    expect(await checkState(await fresh(sara.id))).toEqual({ kind: 'appealed' });

    // Elif decided first, so she may not decide the appeal.
    expect(await decideIdCheck(elif, checkId, { kind: 'approve' }, now)).toEqual({
      ok: false,
      reason: 'sameReviewer',
    });
    await decideIdCheck(
      nadia,
      checkId,
      { kind: 'reject', reason: 'face', message: 'Still no match.' },
      now,
    );
    const state = await checkState(await fresh(sara.id));
    expect(state).toMatchObject({ kind: 'rejected', canAppeal: false });
    expect(await appealIdCheck(await fresh(sara.id), 'Again', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
  });

  it('deletes the pictures 30 days after the decision, and keeps the result', async () => {
    const check = (await adminStore().idChecks()).find((c) => c.memberId === 'member-amina')!;
    expect(await removeOldIdPictures(new Date(now.getTime() + 29 * DAY))).toBe(0);
    expect(await readIdPicture(check.id, 'id')).not.toBeNull();
    const later = new Date(now.getTime() + 31 * DAY);
    expect(await removeOldIdPictures(later)).toBeGreaterThanOrEqual(1);
    expect(await readIdPicture(check.id, 'id')).toBeNull();
    const after = (await adminStore().idChecks()).find((c) => c.id === check.id);
    expect(after).toMatchObject({ status: 'approved', photosRemovedAt: later.toISOString() });
    await expect(fileStorage().read(idPictureKey(check.id, 'selfie'), 1e7)).resolves.toBeNull();
    // A check still waiting keeps its pictures.
    const waiting = (await adminStore().idChecks()).find((c) => c.memberId === 'member-mona')!;
    expect(await readIdPicture(waiting.id, 'id')).not.toBeNull();
  });
});
