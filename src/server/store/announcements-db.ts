import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { Announcement } from '@/types/announcement';
import type { Db } from '../db/connect';
import { announcementReads, announcements } from '../db/schema';
import type { AnnouncementStore } from './announcements';

function toAnnouncement(r: typeof announcements.$inferSelect): Announcement {
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    audience: r.audience,
    important: r.important,
    by: r.by,
    createdAt: r.createdAt.toISOString(),
    startsAt: r.startsAt.toISOString(),
    ...(r.endsAt && { endsAt: r.endsAt.toISOString() }),
    ...(r.withdrawnAt && { withdrawnAt: r.withdrawnAt.toISOString() }),
    ...(r.withdrawnBy !== null && { withdrawnBy: r.withdrawnBy }),
  };
}

/** News from Maskan, in `announcements`, and who read it, in `announcement_reads`. */
export function databaseAnnouncementStore(db: () => Db): AnnouncementStore {
  return {
    async add(a) {
      await db()
        .insert(announcements)
        .values({
          id: a.id,
          title: a.title,
          body: a.body,
          audience: a.audience,
          important: a.important,
          by: a.by,
          createdAt: new Date(a.createdAt),
          startsAt: new Date(a.startsAt),
          endsAt: a.endsAt ? new Date(a.endsAt) : null,
        });
    },
    async all() {
      return (
        await db()
          .select()
          .from(announcements)
          .orderBy(desc(announcements.startsAt), asc(announcements.id))
      ).map(toAnnouncement);
    },
    async get(id) {
      const [row] = await db().select().from(announcements).where(eq(announcements.id, id));
      return row && toAnnouncement(row);
    },
    async withdraw(id, by, at) {
      const done = await db()
        .update(announcements)
        .set({ withdrawnAt: new Date(at), withdrawnBy: by })
        .where(and(eq(announcements.id, id), isNull(announcements.withdrawnAt)))
        .returning({ id: announcements.id });
      return done.length > 0;
    },
    async readsOf(memberId) {
      const rows = await db()
        .select()
        .from(announcementReads)
        .where(eq(announcementReads.memberId, memberId));
      return new Map(rows.map((r) => [r.announcementId, r.readAt.toISOString()]));
    },
    async markRead(memberId, ids, at) {
      if (ids.length === 0) return;
      await db()
        .insert(announcementReads)
        .values(ids.map((announcementId) => ({ announcementId, memberId, readAt: new Date(at) })))
        .onConflictDoNothing();
    },
    async readersOf(id) {
      const rows = await db()
        .select({ memberId: announcementReads.memberId })
        .from(announcementReads)
        .where(eq(announcementReads.announcementId, id));
      return rows.map((r) => r.memberId);
    },
    async removeReadsOf(memberId) {
      await db().delete(announcementReads).where(eq(announcementReads.memberId, memberId));
    },
  };
}
