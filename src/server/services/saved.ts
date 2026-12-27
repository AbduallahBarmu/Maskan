import 'server-only';
import type { Listing } from '@/types/listing';
import { savedStore } from '../store/saved';
import { getSearchableListings } from './listings';

/** Ids of the stays she saved, to fill in the bookmarks. */
export async function getSavedIds(memberId: string): Promise<string[]> {
  return savedStore().ids(memberId);
}

/** The stays she saved that guests can still find, newest saved first. */
export async function getSavedListings(memberId: string): Promise<Listing[]> {
  const [ids, listings] = await Promise.all([savedStore().ids(memberId), getSearchableListings()]);
  const byId = new Map(listings.map((l) => [l.id, l]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export type SaveResult = { ok: true } | { ok: false; reason: 'notFound' };

/** Heart on or off. Only a stay she could find in search can be saved. */
export async function setSaved(
  memberId: string,
  listingId: string,
  saved: boolean,
): Promise<SaveResult> {
  if (!saved) {
    await savedStore().remove(memberId, listingId);
    return { ok: true };
  }
  const findable = (await getSearchableListings()).some((l) => l.id === listingId);
  if (!findable) return { ok: false, reason: 'notFound' };
  await savedStore().add(memberId, listingId);
  return { ok: true };
}
