import type { Notice } from '@/types/notice';
import { getDb } from '../db/client';
import { databaseNoticeStore } from './notices-db';

export interface NoticeStore {
  /** Once per id: a try that is repeated tells her once. */
  add(notice: Notice): Promise<void>;
  /** Hers, newest first. */
  forMember(memberId: string): Promise<Notice[]>;
  /** What staff wrote from a case, newest first. */
  aboutReport(reportId: string): Promise<Notice[]>;
  /** Only her own, and only the first time: the date she read it stays. */
  markRead(memberId: string, id: string, at: string): Promise<void>;
  removeOf(memberId: string): Promise<void>;
}

let current: NoticeStore | undefined;

export function noticeStore(): NoticeStore {
  current ??= databaseNoticeStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setNoticeStore(store: NoticeStore): void {
  current = store;
}

/** Notices in memory: the unit tests' store, and the shape both agree on. */
export function memoryNoticeStore(rows: Notice[] = []): NoticeStore {
  const newest = (keep: (n: Notice) => boolean) =>
    rows
      .filter(keep)
      .map((n) => ({ ...n }))
      .reverse()
      .sort((a, b) => b.at.localeCompare(a.at));
  return {
    async add(notice) {
      if (!rows.some((n) => n.id === notice.id)) rows.push({ ...notice });
    },
    async forMember(memberId) {
      return newest((n) => n.memberId === memberId);
    },
    async aboutReport(reportId) {
      return newest((n) => n.reportId === reportId);
    },
    async markRead(memberId, id, at) {
      const found = rows.find((n) => n.id === id && n.memberId === memberId);
      if (found) found.readAt ??= at;
    },
    async removeOf(memberId) {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].memberId === memberId) rows.splice(i, 1);
      }
    },
  };
}
