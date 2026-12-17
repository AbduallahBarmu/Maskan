import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { TripShare } from '@/types/safety';
import type { Db } from '../db/connect';
import { tripShares, trustedContacts } from '../db/schema';
import type { SafetyStore } from './safety';

type ShareRow = typeof tripShares.$inferSelect;

/** Trusted contacts in `trusted_contacts`, Trip Share links in `trip_shares`. */
export function databaseSafetyStore(db: () => Db): SafetyStore {
  return {
    async contacts(memberId) {
      const rows = await db()
        .select()
        .from(trustedContacts)
        .where(eq(trustedContacts.memberId, memberId))
        .orderBy(asc(trustedContacts.createdAt), asc(trustedContacts.id));
      return rows.map(({ id, name, contact }) => ({ id, name, contact }));
    },
    async addContact(memberId, c) {
      await db()
        .insert(trustedContacts)
        .values({ ...c, memberId });
    },
    async removeContact(memberId, id) {
      const gone = await db()
        .delete(trustedContacts)
        .where(and(eq(trustedContacts.memberId, memberId), eq(trustedContacts.id, id)))
        .returning({ id: trustedContacts.id });
      return gone.length > 0;
    },
    async deleteContactsOf(memberId) {
      await db().delete(trustedContacts).where(eq(trustedContacts.memberId, memberId));
    },
    async shares(memberId) {
      const rows = await db()
        .select()
        .from(tripShares)
        .where(memberId ? eq(tripShares.memberId, memberId) : undefined)
        .orderBy(desc(tripShares.createdAt));
      return rows.map(toShare);
    },
    async share(token) {
      const [row] = await db().select().from(tripShares).where(eq(tripShares.token, token));
      return row && toShare(row);
    },
    async addShare(s) {
      await db()
        .insert(tripShares)
        .values({
          ...s,
          createdAt: new Date(s.createdAt),
          stoppedAt: s.stoppedAt ? new Date(s.stoppedAt) : null,
        });
    },
    async stopShare(token, at) {
      await db()
        .update(tripShares)
        .set({ stoppedAt: new Date(at) })
        .where(and(eq(tripShares.token, token), isNull(tripShares.stoppedAt)));
    },
    async stopSharesOf(memberId, at) {
      await db()
        .update(tripShares)
        .set({ stoppedAt: new Date(at) })
        .where(and(eq(tripShares.memberId, memberId), isNull(tripShares.stoppedAt)));
    },
  };
}

function toShare(row: ShareRow): TripShare {
  return {
    token: row.token,
    memberId: row.memberId,
    kind: row.kind,
    subjectId: row.subjectId,
    createdAt: row.createdAt.toISOString(),
    ...(row.stoppedAt ? { stoppedAt: row.stoppedAt.toISOString() } : {}),
  };
}
