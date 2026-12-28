import { getDb } from '../db/client';
import { databaseSavedStore } from './saved-db';

/** Stays members saved with the bookmark. One row per member and listing. */
export interface SavedStore {
  /** Listing ids she saved, newest first. */
  ids(memberId: string): Promise<string[]>;
  /** Saving twice keeps one. */
  add(memberId: string, listingId: string): Promise<void>;
  remove(memberId: string, listingId: string): Promise<void>;
}

let current: SavedStore | undefined;

export function savedStore(): SavedStore {
  current ??= databaseSavedStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setSavedStore(store: SavedStore): void {
  current = store;
}

/** Saved stays in memory: the unit tests' store, and the shape both agree on. */
export function memorySavedStore(rows: Array<{ memberId: string; listingId: string }> = []) {
  const store: SavedStore = {
    async ids(memberId) {
      return rows
        .filter((r) => r.memberId === memberId)
        .map((r) => r.listingId)
        .reverse();
    },
    async add(memberId, listingId) {
      if (!rows.some((r) => r.memberId === memberId && r.listingId === listingId)) {
        rows.push({ memberId, listingId });
      }
    },
    async remove(memberId, listingId) {
      const i = rows.findIndex((r) => r.memberId === memberId && r.listingId === listingId);
      if (i >= 0) rows.splice(i, 1);
    },
  };
  return store;
}
