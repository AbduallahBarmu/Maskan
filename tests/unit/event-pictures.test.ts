import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eventPicture } from '@/lib/event-rules';
import { addDays, isoDay } from '@/lib/stay-rules';
import { members } from '@/server/db/sample/members';
import { decideEvent, getPost } from '@/server/services/admin/posts';
import {
  readEventPicture,
  removeEventPicturesOf,
  startEventPicture,
} from '@/server/services/event-pictures';
import { createEvent, editEvent, getEventToEdit } from '@/server/services/events';
import { fileStorage, setFileStorage } from '@/server/storage';
import { localStorage, readTicket } from '@/server/storage/local';
import { eventStore } from '@/server/store/events';
import type { EventInput, EventPictures } from '@/types/event';
import type { Member } from '@/types/member';

const now = new Date();
const m = (id: string) => members.find((x) => x.id === `member-${id}`) as Member;
const layla = m('layla');
const aisha = m('aisha');
const moderator = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator' as const,
  dutyUntil: '22:00',
};
const no = async () => false;
let dir: string;

beforeAll(async () => {
  process.env.BETTER_AUTH_SECRET ??= 'unit-test-secret-0000000000000000000000';
  dir = await mkdtemp(path.join(tmpdir(), 'maskan-event-'));
  setFileStorage(localStorage(dir));
});
afterAll(async () => {
  setFileStorage(undefined);
  await rm(dir, { recursive: true, force: true });
});

async function upload(member: Member) {
  const body = await sharp({
    create: { width: 1400, height: 1400, channels: 3, background: '#a08060' },
  })
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '41/1 0/1 0/1' } })
    .jpeg()
    .toBuffer();
  const start = await startEventPicture(member, { type: 'image/jpeg', size: body.length });
  if (!start.ok) throw new Error(start.reason);
  const ticket = readTicket(start.target.url.split('/').pop()!, new Date());
  await fileStorage().write(ticket!.key, body, 'image/jpeg');
  return start.id;
}

const input = (pictures?: EventPictures): EventInput => ({
  title: 'Tea and books',
  date: addDays(isoDay(now), 10),
  startTime: '17:00',
  area: 'Fatih',
  meetingPoint: 'Room 4',
  capacity: 8,
  price: null,
  approval: false,
  description: 'Bring a book.',
  category: 'social',
  languages: ['Arabic'],
  venueConfirmed: true,
  pictures,
});

async function create(pictures?: EventPictures) {
  const made = await createEvent(layla, input(pictures), now);
  if (!made.ok) throw new Error(made.reason);
  return made.id;
}
const get = async (id: string) => (await eventStore().get(id))!;
const files = (id: string) => readdir(path.join(dir, 'event-pictures', id));

describe('event pictures', () => {
  it('are cropped to their place, without metadata', async () => {
    const [card, banner] = [await upload(layla), await upload(layla)];
    const id = await create({ card, banner });
    const size = async (picture: string) => {
      const meta = await sharp((await readEventPicture(id, picture, layla, no))!).metadata();
      expect(meta.exif).toBeUndefined();
      return [meta.width, meta.height];
    };
    expect(await size(card)).toEqual([1080, 1080]);
    expect(await size(banner)).toEqual([1600, 900]);
  });

  it('are seen by others only once a moderator approved the event', async () => {
    const card = await upload(layla);
    const id = await create({ card });
    expect(await readEventPicture(id, card, null, no)).toBeNull();
    expect(await readEventPicture(id, card, aisha, no)).toBeNull();
    expect(await readEventPicture(id, card, aisha, async () => true)).not.toBeNull();
    expect(await decideEvent(moderator, id, true, '', now)).toEqual({ ok: true });
    expect(await readEventPicture(id, card, null, no)).not.toBeNull();
    expect(await readEventPicture('food-walk', card, null, no)).toBeNull();
  });

  it('a new one goes back to a moderator; taking one away does not', async () => {
    const [card, banner] = [await upload(layla), await upload(layla)];
    const id = await create({ card, banner });
    const seen = (await getPost(moderator, 'event', id, now))!.seen;
    await decideEvent(moderator, id, true, '', now, seen);

    const saved = (await getEventToEdit(layla.id, id))!;
    expect(saved.pictures).toEqual({ card, banner });
    await editEvent(layla.id, id, { ...saved, capacity: 9 }, now);
    expect((await get(id)).state).toBe('live');

    await editEvent(layla.id, id, { ...saved, pictures: { card: null, banner } }, now);
    expect(await get(id)).toMatchObject({ state: 'live', bannerImage: banner });
    expect(eventPicture(await get(id), 'card')).toBe(`/api/event-pictures/${id}/${banner}`);
    expect(await files(id)).toEqual([`${banner}.jpg`]);

    // An edit that says nothing about pictures keeps them.
    await editEvent(layla.id, id, input(), now);
    expect((await get(id)).bannerImage).toBe(banner);

    const next = await upload(layla);
    await editEvent(layla.id, id, input({ banner: next }), now);
    expect(await get(id)).toMatchObject({ state: 'underReview', bannerImage: next });
    expect(await files(id)).toEqual([`${next}.jpg`]);
    // The moderator who read it before the change reads it again.
    expect(await decideEvent(moderator, id, true, '', now, seen)).toEqual({
      ok: false,
      reason: 'changed',
    });
  });

  it('refuses another member’s upload, a missing one, and a made-up address', async () => {
    const hers = await upload(aisha);
    for (const card of [hers, crypto.randomUUID(), '../../listings/x']) {
      expect(await createEvent(layla, input({ card }), now)).toMatchObject({
        ok: false,
        errors: { pictures: 'required' },
      });
    }
    // One bad picture: the other one she sent is not left behind.
    const banner = await upload(layla);
    await createEvent(layla, input({ card: crypto.randomUUID(), banner }), now);
    expect(await files(`incoming/${layla.id}`)).toEqual([]);
  });

  it('only verified women may send one', async () => {
    const pending = members.find((x) => x.tier === 'pending')!;
    expect(await startEventPicture(pending, { type: 'image/jpeg', size: 10 })).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(await startEventPicture(layla, { type: 'text/html', size: 10 })).toEqual({
      ok: false,
      reason: 'notImage',
    });
  });

  it('go when her account goes', async () => {
    const card = await upload(layla);
    const id = await create({ card });
    await removeEventPicturesOf(layla.id);
    expect((await get(id)).cardImage).toBeUndefined();
    expect(await files(id)).toEqual([]);
  });
});
