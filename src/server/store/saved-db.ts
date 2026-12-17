import { and, desc, eq } from 'drizzle-orm';
import type { Db } from '../db/connect';
import { savedListings } from '../db/schema';
import type { SavedStore } from './saved';

/** Saved stays in `saved_listings`. */
export function databaseSavedStore(db: () => Db): SavedStore {
  return {
    async ids(memberId) {
      const rows = await db()
        .select({ listingId: savedListings.listingId })
        .from(savedListings)
        .where(eq(savedListings.userId, memberId))
        .orderBy(desc(savedListings.createdAt));
      return rows.map((r) => r.listingId);
    },
    async add(memberId, listingId) {
      await db()
        .insert(savedListings)
        .values({ userId: memberId, listingId })
        .onConflictDoNothing();
    },
    async remove(memberId, listingId) {
      await db()
        .delete(savedListings)
        .where(and(eq(savedListings.userId, memberId), eq(savedListings.listingId, listingId)));
    },
  };
}
