import type { Announcement } from '@/types/announcement';
import { getDb } from '../db/client';
import { databaseAnnouncementStore } from './announcements-db';

export interface AnnouncementStore {
  add(announcement: Announcement): Promise<void>;
  /** The one that starts last first. */
  all(): Promise<Announcement[]>;
  get(id: string): Promise<Announcement | undefined>;
  /** False when it was withdrawn already: the first name and time stay. */
  withdraw(id: string, by: string, at: string): Promise<boolean>;
  /** What she read, and when. */
  readsOf(memberId: string): Promise<Map<string, string>>;
  /** Only the first time counts. */
  markRead(memberId: string, ids: string[], at: string): Promise<void>;
  /** Who read one. */
  readersOf(id: string): Promise<string[]>;
  removeReadsOf(memberId: string): Promise<void>;
}

let current: AnnouncementStore | undefined;

export function announcementStore(): AnnouncementStore {
  current ??= databaseAnnouncementStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setAnnouncementStore(store: AnnouncementStore): void {
  current = store;
}

/** Announcements in memory: the unit tests' store. */
export function memoryAnnouncementStore(rows: Announcement[] = []): AnnouncementStore {
  const reads = new Map<string, Map<string, string>>();
  return {
    async add(announcement) {
      rows.push({ ...announcement });
    },
    async all() {
      return rows
        .map((a) => ({ ...a }))
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt) || a.id.localeCompare(b.id));
    },
    async get(id) {
      const found = rows.find((a) => a.id === id);
      return found && { ...found };
    },
    async withdraw(id, by, at) {
      const found = rows.find((a) => a.id === id);
      if (!found || found.withdrawnAt) return false;
      found.withdrawnAt = at;
      found.withdrawnBy = by;
      return true;
    },
    async readsOf(memberId) {
      return new Map(reads.get(memberId));
    },
    async markRead(memberId, ids, at) {
      const hers = reads.get(memberId) ?? new Map<string, string>();
      for (const id of ids) if (!hers.has(id)) hers.set(id, at);
      reads.set(memberId, hers);
    },
    async readersOf(id) {
      return [...reads].filter(([, hers]) => hers.has(id)).map(([memberId]) => memberId);
    },
    async removeReadsOf(memberId) {
      reads.delete(memberId);
    },
  };
}
