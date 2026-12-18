import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { emptyDraft } from '@/lib/hosting-rules';
import {
  MAX_LISTING_PHOTOS,
  MAX_PHOTO_BYTES,
  photoKey,
  photoProblem,
  photoSrc,
} from '@/lib/photo-rules';
import { members } from '@/server/db/sample/members';
import {
  deletePhoto,
  finishPhotoUpload,
  mayView,
  readPhoto,
  removeDroppedPhotos,
  startPhotoUpload,
} from '@/server/services/photos';
import { fileStorage, setFileStorage } from '@/server/storage';
import { localStorage, makeTicket, readTicket } from '@/server/storage/local';
import { listingStore } from '@/server/store/listings';

const host = 'member-maryam';
let dir: string;
let listingId: string;

beforeAll(async () => {
  process.env.BETTER_AUTH_SECRET ??= 'unit-test-secret-0000000000000000000000';
  dir = await mkdtemp(path.join(tmpdir(), 'maskan-photos-'));
  setFileStorage(localStorage(dir));
  listingId = (await listingStore().create(host, emptyDraft())).id;
});
afterAll(async () => {
  setFileStorage(undefined);
  await rm(dir, { recursive: true, force: true });
});

/** A JPEG that carries a GPS position, the way a phone photo can. */
const phonePhoto = () =>
  sharp({ create: { width: 2400, height: 1600, channels: 3, background: '#c8b49a' } })
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '41/1 0/1 0/1' } })
    .jpeg()
    .toBuffer();

/** What her browser does with the address it was given. */
async function uploadAs(body: Buffer, type = 'image/jpeg') {
  const start = await startPhotoUpload(host, listingId, { type, size: body.length });
  if (!start.ok) throw new Error(start.reason);
  const ticket = readTicket(start.target.url.split('/').pop()!, new Date());
  await fileStorage().write(ticket!.key, body, type);
  return finishPhotoUpload(host, listingId, start.uploadId);
}

const files = async () =>
  (await readdir(dir, { recursive: true })).filter((f) => f.endsWith('.webp')).sort();

describe('photo rules', () => {
  it('takes JPEG, PNG and WebP up to 10 MB, and 20 photos', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 1 }, 0)).toBeNull();
    expect(photoProblem({ type: 'image/heic', size: 1 }, 0)).toBe('type');
    expect(photoProblem({ type: 'image/png', size: MAX_PHOTO_BYTES + 1 }, 0)).toBe('tooLarge');
    expect(photoProblem({ type: 'image/png', size: 0 }, 0)).toBe('empty');
    expect(photoProblem({ type: 'image/png', size: 1 }, MAX_LISTING_PHOTOS)).toBe('tooMany');
  });

  it('serves stored photos through the app, and sample photos from the site', () => {
    expect(photoSrc({ id: 'p1', storageKey: 'listings/l/p1' }, 'card')).toBe('/api/photos/p1/card');
    expect(photoSrc({ id: 'p2', storageKey: '/images/room.jpg' }, 'card')).toBe('/images/room.jpg');
  });
});

describe('upload tickets (local storage)', () => {
  const ticket = { key: 'incoming/l/u', type: 'image/png', size: 10 };

  it('reads back a ticket the server signed', () => {
    const until = Math.floor(Date.now() / 1000) + 60;
    expect(readTicket(makeTicket({ ...ticket, until }), new Date())).toEqual({ ...ticket, until });
  });

  it('refuses a changed or expired ticket', () => {
    const until = Math.floor(Date.now() / 1000) + 60;
    const [body, mac] = makeTicket({ ...ticket, until }).split('.');
    const bigger = Buffer.from(JSON.stringify({ ...ticket, size: 10_000, until })).toString(
      'base64url',
    );
    expect(readTicket(`${bigger}.${mac}`, new Date())).toBeNull();
    expect(readTicket(`${body}.${mac}`, new Date(Date.now() + 120_000))).toBeNull();
  });

  it('never writes outside its folder', async () => {
    await expect(
      fileStorage().write('../escape.txt', Buffer.from('x'), 'text/plain'),
    ).rejects.toThrow();
  });
});

describe('uploading a photo', () => {
  it('keeps three WebP sizes without the GPS position, and adds it to her draft', async () => {
    const result = await uploadAs(await phonePhoto());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const stored = await files();
    expect(stored).toHaveLength(3);
    expect(stored.some((f) => f.startsWith('incoming'))).toBe(false);
    const large = await sharp(
      path.join(dir, photoKey(listingId, result.photoId, 'large')),
    ).metadata();
    expect(large).toMatchObject({ format: 'webp', width: 1600 });
    expect(large.exif).toBeUndefined();
    const thumb = await sharp(
      path.join(dir, photoKey(listingId, result.photoId, 'thumb')),
    ).metadata();
    expect(thumb.width).toBe(400);
    expect((await listingStore().get(listingId))?.host.draft.photos).toEqual([result.photoId]);
  });

  it('refuses a file that is not really an image', async () => {
    expect(await uploadAs(Buffer.from('not a photo at all'), 'image/png')).toEqual({
      ok: false,
      reason: 'notImage',
    });
  });

  it('refuses another host and a listing under review', async () => {
    expect(
      await startPhotoUpload('member-zeynep', listingId, { type: 'image/png', size: 5 }),
    ).toEqual({ ok: false, reason: 'notAllowed' });
    expect(
      await startPhotoUpload('member-zeynep', 'hl-zeynep-balcony', { type: 'image/png', size: 5 }),
    ).toEqual({ ok: false, reason: 'notAllowed' });
  });
});

describe('who sees a photo', () => {
  it('shows a pending photo to its host and staff only', async () => {
    const [photo] = await listingStore().photos(listingId);
    const byId = (id: string) => members.find((m) => m.id === id) ?? null;
    expect(await mayView(photo, null)).toBe(false);
    expect(await mayView(photo, byId('member-layla'))).toBe(false);
    expect(await mayView(photo, byId(host))).toBe(true);
    const staff = members.find((m) => m.roles.includes('moderator'))!;
    expect(await mayView(photo, staff)).toBe(true);
    expect(await readPhoto(photo.id, 'card', null)).toBeNull();
    expect((await readPhoto(photo.id, 'card', byId(host)))?.public).toBe(false);
  });

  it('approval orders her photos, makes them public and drops the removed one', async () => {
    const second = await uploadAs(await phonePhoto());
    const third = await uploadAs(await phonePhoto());
    if (!second.ok || !third.ok) throw new Error('upload failed');
    const [first] = (await listingStore().get(listingId))!.host.draft.photos;
    const draft = (await listingStore().get(listingId))!.host.draft;
    // She makes the third the cover and takes the second out of the draft only.
    await listingStore().update(listingId, { draft: { ...draft, photos: [third.photoId, first] } });
    await removeDroppedPhotos(await listingStore().publish(listingId, new Date()));
    const photos = await listingStore().photos(listingId);
    expect(photos.map((p) => [p.id, p.position, p.status])).toEqual([
      [third.photoId, 0, 'approved'],
      [first, 1, 'approved'],
    ]);
    expect(await files()).toHaveLength(6);
    expect((await readPhoto(third.photoId, 'card', null))?.public).toBe(true);
  });

  it('deletes a pending photo and its files when she removes it', async () => {
    const extra = await uploadAs(await phonePhoto());
    if (!extra.ok) throw new Error('upload failed');
    expect(await files()).toHaveLength(9);
    expect(await deletePhoto(host, listingId, extra.photoId)).toEqual({ ok: true });
    expect(await files()).toHaveLength(6);
    expect(await listingStore().photo(extra.photoId)).toBeUndefined();
    expect((await listingStore().get(listingId))?.host.draft.photos).not.toContain(extra.photoId);
  });
});
