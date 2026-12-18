import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../db/connect';
import { alerts } from '../db/schema';
import type { AlertKind, AlertStore } from './alerts';

/** "Tell me when one is added", in `alerts`. */
export function databaseAlertStore(db: () => Db): AlertStore {
  const one = (memberId: string, kind: AlertKind, city: string) =>
    and(eq(alerts.userId, memberId), eq(alerts.kind, kind), eq(alerts.city, city));
  return {
    async forMember(memberId) {
      const rows = await db()
        .select()
        .from(alerts)
        .where(eq(alerts.userId, memberId))
        .orderBy(asc(alerts.createdAt));
      return rows.map((r) => ({
        memberId: r.userId,
        kind: r.kind,
        city: r.city,
        known: r.known,
        createdAt: r.createdAt.toISOString(),
      }));
    },
    async add(alert) {
      await db()
        .insert(alerts)
        .values({
          userId: alert.memberId,
          kind: alert.kind,
          city: alert.city,
          known: alert.known,
          createdAt: new Date(alert.createdAt),
        })
        .onConflictDoNothing();
    },
    async setKnown(memberId, kind, city, known) {
      await db()
        .update(alerts)
        .set({ known })
        .where(one(memberId, kind, city));
    },
    async remove(memberId, kind, city) {
      await db()
        .delete(alerts)
        .where(one(memberId, kind, city));
    },
  };
}
