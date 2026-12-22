import { asc, eq } from 'drizzle-orm';
import type { Review } from '@/types/review';
import type { Db } from '../db/connect';
import { reviews } from '../db/schema';
import type { ReviewStore } from './reviews';

type Row = typeof reviews.$inferSelect;

/** Reviews in `reviews`. */
export function databaseReviewStore(db: () => Db): ReviewStore {
  async function read(id?: string) {
    const rows = await db()
      .select()
      .from(reviews)
      .where(id === undefined ? undefined : eq(reviews.id, id))
      .orderBy(asc(reviews.createdAt), asc(reviews.id));
    return rows.map(toReview);
  }
  return {
    all: () => read(),
    async get(id) {
      return (await read(id))[0];
    },
    async insert(review) {
      await db().insert(reviews).values(toRow(review));
    },
    async save(review) {
      const { id, ...fields } = toRow(review);
      await db().update(reviews).set(fields).where(eq(reviews.id, id));
    },
  };
}

export function toRow(r: Review) {
  return {
    id: r.id,
    subjectKind: r.subject.kind,
    subjectId: r.subject.id,
    authorId: r.authorId,
    aboutId: r.aboutId,
    rating: r.rating,
    again: r.again ?? null,
    text: r.text,
    createdAt: new Date(r.createdAt),
    editedAt: r.editedAt ? new Date(r.editedAt) : null,
    replyText: r.reply?.text ?? null,
    replyAt: r.reply ? new Date(r.reply.at) : null,
    deleted: r.deleted ?? false,
    removed: r.removed ?? false,
    removedBy: r.removal?.by ?? null,
    removedAt: r.removal ? new Date(r.removal.at) : null,
    removedReason: r.removal?.reason ?? null,
  };
}

function toReview(row: Row): Review {
  return {
    id: row.id,
    subject: { kind: row.subjectKind, id: row.subjectId },
    authorId: row.authorId,
    aboutId: row.aboutId,
    rating: row.rating,
    ...(row.again !== null ? { again: row.again } : {}),
    text: row.text,
    createdAt: row.createdAt.toISOString(),
    ...(row.editedAt ? { editedAt: row.editedAt.toISOString() } : {}),
    ...(row.replyText && row.replyAt
      ? { reply: { text: row.replyText, at: row.replyAt.toISOString() } }
      : {}),
    ...(row.deleted ? { deleted: true } : {}),
    ...(row.removed ? { removed: true } : {}),
    ...(row.removedBy && row.removedAt
      ? {
          removal: {
            by: row.removedBy,
            at: row.removedAt.toISOString(),
            reason: row.removedReason ?? '',
          },
        }
      : {}),
  };
}
