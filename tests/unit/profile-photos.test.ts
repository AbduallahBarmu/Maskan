import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import { updateProfile, type ProfileUpdate } from '@/server/services/members';
import { readProfilePhoto, startProfilePhoto } from '@/server/services/profile-photos';
import { fileStorage, setFileStorage } from '@/server/storage';
import { localStorage, readTicket } from '@/server/storage/local';
import { memberStore } from '@/server/store/members';
import type { Member } from '@/types/member';

const now = new Date();
let dir: string;
const get = async (id: string) => (await memberStore().get(id))!;

beforeAll(async () => {
  process.env.BETTER_AUTH_SECRET ??= 'unit-test-secret-0000000000000000000000';
  dir = await mkdtemp(path.join(tmpdir(), 'maskan-profile-'));
  setFileStorage(localStorage(dir));
});
afterAll(async () => {
  setFileStorage(undefined);
  await rm(dir, { recursive: true, force: true });
});

const photo = () =>
  sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#a08060' } })
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '41/1 0/1 0/1' } })
    .jpeg()
    .toBuffer();

async function upload(member: Member) {
  const body = await photo();
  const start = await startProfilePhoto(member, { type: 'image/jpeg', size: body.length });
  if (!start.ok) throw new Error(start.reason);
  const ticket = readTicket(start.target.url.split('/').pop()!, new Date());
  await fileStorage().write(ticket!.key, body, 'image/jpeg');
  return start.id;
}

const profile = (m: Member, photoId?: string): ProfileUpdate => ({
  displayName: m.firstName,
  bio: m.bio,
  birthDate: m.birthDate,
  city: m.city,
  languages: m.languages,
  ...(photoId && { photoId }),
});

describe('profile photos', () => {
  it('are kept square and without metadata, and replace the old one', async () => {
    const layla = await get('member-layla');
    const first = await upload(layla);
    expect(await updateProfile(layla.id, profile(layla, first), now)).toEqual({ ok: true });
    expect((await get(layla.id)).photo).toBe(`/api/profile-photos/member-layla/${first}`);

    const maryam = await get('member-maryam');
    const seen = await readProfilePhoto(layla.id, first, maryam);
    const meta = await sharp(seen!).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([512, 512, 'jpeg']);
    expect(meta.exif).toBeUndefined();

    const second = await upload(await get(layla.id));
    await updateProfile(layla.id, profile(await get(layla.id), second), now);
    expect(await readProfilePhoto(layla.id, first, maryam)).toBeNull();
    expect(await readProfilePhoto(layla.id, second, maryam)).not.toBeNull();
    const files = await readdir(path.join(dir, 'profile-photos', 'member-layla'));
    expect(files).toEqual([`${second}.jpg`]);
  });

  it('only verified women, she herself and staff see it', async () => {
    const layla = await get('member-layla');
    const id = layla.photo!.split('/').pop()!;
    const pending = members.find((m) => m.tier === 'pending')!;
    const staff = members.find((m) => m.roles.includes('moderator'))!;
    expect(await readProfilePhoto(layla.id, id, null)).toBeNull();
    expect(await readProfilePhoto(layla.id, id, pending)).toBeNull();
    expect(await readProfilePhoto(layla.id, id, layla)).not.toBeNull();
    expect(await readProfilePhoto(layla.id, id, staff)).not.toBeNull();
  });

  it('a photo that never arrived is refused and the old one stays', async () => {
    const layla = await get('member-layla');
    const before = layla.photo;
    expect(await updateProfile(layla.id, profile(layla, crypto.randomUUID()), now)).toEqual({
      ok: false,
      errors: { photo: 'notImage' },
    });
    expect((await get(layla.id)).photo).toBe(before);
  });
});
