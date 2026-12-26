import 'server-only';
import { canRequestToBook } from '@/lib/booking-rules';
import { maySeeEvent } from '@/lib/event-rules';
import type { EventPictures, MaskanEvent } from '@/types/event';
import type { Member } from '@/types/member';
import { fileStorage, type UploadTarget } from '../storage';
import { eventStore } from '../store/events';
import { memberMay } from './member-permissions';
import { getPublicProfile } from './members';
import {
  keepCleanPicture,
  MAX_PICTURE_BYTES,
  pictureProblem,
  UUID,
  type FileProblem,
  type PhotoInfo,
} from './pictures';

/**
 * The organizer's own pictures for an event: a square one for its card and a wide one for
 * its page. They are in private storage, and seen by whoever may see the event: until a
 * moderator approves it, that is not everyone.
 */

const CROPS = {
  card: { width: 1080, height: 1080 },
  banner: { width: 1600, height: 900 },
} as const;
const SLOTS = ['card', 'banner'] as const;

const incoming = (memberId: string, id: string) => `event-pictures/incoming/${memberId}/${id}`;
const storageKey = (eventId: string, id: string) => `event-pictures/${eventId}/${id}.jpg`;

export type PictureUpload =
  | { ok: true; id: string; target: UploadTarget }
  | { ok: false; reason: FileProblem | 'notAllowed' };

/** Step 1: an address her browser sends one picture to. It is kept when she saves the event. */
export async function startEventPicture(member: Member, file: PhotoInfo): Promise<PictureUpload> {
  const organizes = async () =>
    (await eventStore().all()).some((e) => e.organizerId === member.id && e.state !== 'cancelled');
  if (
    !canRequestToBook(member) ||
    !((await memberMay(member, 'createEvents')) || (await organizes()))
  ) {
    return { ok: false, reason: 'notAllowed' };
  }
  const problem = pictureProblem(file);
  if (problem) return { ok: false, reason: problem };
  const id = crypto.randomUUID();
  const target = await fileStorage().uploadTarget(incoming(member.id, id), file.type, file.size);
  return { ok: true, id, target };
}

type Current = Pick<MaskanEvent, 'cardImage' | 'bannerImage'>;

export type PictureChange =
  | {
      ok: true;
      images: Current;
      /** She sent a new one: a moderator has not seen it. */
      added: boolean;
      /** Files the event no longer shows; remove them once it is saved. */
      replaced: string[];
    }
  | { ok: false };

/**
 * Step 2, when she saves the event: new pictures are cropped, cleaned and kept. `wanted`
 * says what she wants in each place; without it, or with a place left out, nothing changes.
 */
export async function keepEventPictures(
  memberId: string,
  eventId: string,
  current: Current,
  wanted: EventPictures | undefined,
): Promise<PictureChange> {
  const now = { card: current.cardImage, banner: current.bannerImage };
  const next = { ...now };
  const kept: string[] = [];
  const replaced: string[] = [];
  for (const slot of SLOTS) {
    const id = wanted?.[slot];
    if (id === undefined || id === (now[slot] ?? null)) continue;
    if (id !== null) {
      const key = storageKey(eventId, id);
      const ok =
        typeof id === 'string' &&
        UUID.test(id) &&
        (await keepCleanPicture(incoming(memberId, id), key, { crop: CROPS[slot] }));
      if (!ok) {
        // Nothing is kept: not the other place's picture either.
        const sent = SLOTS.map((s) => wanted?.[s]).filter(
          (s): s is string => typeof s === 'string' && UUID.test(s),
        );
        await fileStorage().remove([...kept, ...sent.map((s) => incoming(memberId, s))]);
        return { ok: false };
      }
      kept.push(key);
    }
    const old = now[slot];
    if (old) replaced.push(storageKey(eventId, old));
    next[slot] = id ?? undefined;
  }
  return {
    ok: true,
    images: { cardImage: next.card, bannerImage: next.banner },
    added: kept.length > 0,
    replaced,
  };
}

export async function removePictureFiles(keys: string[]): Promise<void> {
  if (keys.length > 0) await fileStorage().remove(keys);
}

/** When her account is deleted, the pictures of her events go with it. */
export async function removeEventPicturesOf(memberId: string): Promise<void> {
  for (const event of await eventStore().all()) {
    const ids = [event.cardImage, event.bannerImage].filter((id) => id !== undefined);
    if (event.organizerId !== memberId || ids.length === 0) continue;
    await eventStore().save({ ...event, cardImage: undefined, bannerImage: undefined });
    await removePictureFiles(ids.map((id) => storageKey(event.id, id)));
  }
}

/**
 * One of an event's current pictures, or null. The same women see it as see the event;
 * `reviewing` is staff who may review events, checked by the caller.
 */
export async function readEventPicture(
  eventId: string,
  id: string,
  viewer: Member | null,
  reviewing: () => Promise<boolean>,
): Promise<Buffer | null> {
  if (!UUID.test(id)) return null;
  const event = await eventStore().get(eventId);
  if (!event || (event.cardImage !== id && event.bannerImage !== id)) return null;
  const allowed =
    (maySeeEvent(event, viewer?.id ?? '', await eventStore().rsvps(eventId)) &&
      (await getPublicProfile(event.organizerId, new Date())) !== null) ||
    (await reviewing());
  return allowed ? fileStorage().read(storageKey(eventId, id), MAX_PICTURE_BYTES) : null;
}
