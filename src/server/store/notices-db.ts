import { and, desc, eq, isNull, type SQL } from 'drizzle-orm';
import type { Notice } from '@/types/notice';
import type { Db } from '../db/connect';
import { notices } from '../db/schema';
import type { NoticeStore } from './notices';

function toNotice(r: typeof notices.$inferSelect): Notice {
  return {
    id: r.id,
    memberId: r.memberId,
    kind: r.kind,
    at: r.at.toISOString(),
    by: r.by,
    ...(r.text !== null && { text: r.text }),
    ...(r.title !== null && { title: r.title }),
    ...(r.subjectKind && r.subjectId && { subject: { kind: r.subjectKind, id: r.subjectId } }),
    ...(r.until && { until: r.until.toISOString() }),
    ...(r.reportId !== null && { reportId: r.reportId }),
    ...(r.readAt && { readAt: r.readAt.toISOString() }),
  };
}

/** Messages from Maskan, in `notices`. */
export function databaseNoticeStore(db: () => Db): NoticeStore {
  const newest = async (where: SQL) =>
    (await db().select().from(notices).where(where).orderBy(desc(notices.at), desc(notices.n))).map(
      toNotice,
    );
  return {
    async add({ subject, at, until, readAt, ...notice }) {
      await db()
        .insert(notices)
        .values({
          ...notice,
          subjectKind: subject?.kind,
          subjectId: subject?.id,
          at: new Date(at),
          until: until ? new Date(until) : null,
          readAt: readAt ? new Date(readAt) : null,
        })
        .onConflictDoNothing({ target: notices.id });
    },
    forMember(memberId) {
      return newest(eq(notices.memberId, memberId));
    },
    aboutReport(reportId) {
      return newest(eq(notices.reportId, reportId));
    },
    async markRead(memberId, id, at) {
      await db()
        .update(notices)
        .set({ readAt: new Date(at) })
        .where(and(eq(notices.id, id), eq(notices.memberId, memberId), isNull(notices.readAt)));
    },
    async removeOf(memberId) {
      await db().delete(notices).where(eq(notices.memberId, memberId));
    },
  };
}
