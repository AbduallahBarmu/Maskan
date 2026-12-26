import { asc, eq, sql, type SQL } from 'drizzle-orm';
import type { MaskanEvent, Rsvp } from '@/types/event';
import type { Db } from '../db/connect';
import { eventRecords, events, rsvps } from '../db/schema';
import type { EventStore } from './events';

type EventRow = typeof events.$inferSelect;
type RsvpRow = typeof rsvps.$inferSelect;

/** Events in `events`, answers in `rsvps`, no-shows in `event_records`. */
export function databaseEventStore(db: () => Db): EventStore {
  async function readEvents(where?: SQL) {
    const rows = await db()
      .select()
      .from(events)
      .where(where)
      .orderBy(asc(events.createdAt), asc(events.id));
    return rows.map(toEvent);
  }

  async function readRsvps(where?: SQL) {
    const rows = await db()
      .select()
      .from(rsvps)
      .where(where)
      .orderBy(asc(rsvps.eventId), asc(rsvps.position));
    return rows.map(toRsvp);
  }

  async function record(memberId: string) {
    const [row] = await db().select().from(eventRecords).where(eq(eventRecords.memberId, memberId));
    return row;
  }

  return {
    all: () => readEvents(),
    async get(id) {
      return (await readEvents(eq(events.id, id)))[0];
    },
    async insert(event) {
      await db().insert(events).values(toRow(event));
    },
    async save(event) {
      const { id, ...fields } = toRow(event);
      await db().update(events).set(fields).where(eq(events.id, id));
    },
    rsvps: (eventId) => readRsvps(eventId === undefined ? undefined : eq(rsvps.eventId, eventId)),
    rsvpsOf: (memberId) => readRsvps(eq(rsvps.memberId, memberId)),
    async saveRsvps(eventId, list) {
      await db().transaction(async (tx) => {
        await tx.delete(rsvps).where(eq(rsvps.eventId, eventId));
        if (list.length > 0) {
          await tx.insert(rsvps).values(list.map((r, i) => toRsvpRow(r, i)));
        }
      });
    },
    async deleteRsvpsOf(memberId) {
      await db().delete(rsvps).where(eq(rsvps.memberId, memberId));
    },
    async noShows(memberId) {
      return (await record(memberId))?.noShows ?? 0;
    },
    async addNoShows(memberIds) {
      if (memberIds.length === 0) return;
      await db()
        .insert(eventRecords)
        .values(memberIds.map((memberId) => ({ memberId, noShows: 1 })))
        .onConflictDoUpdate({
          target: eventRecords.memberId,
          set: { noShows: sql`${eventRecords.noShows} + 1` },
        });
    },
    async heldBefore(memberId) {
      return (await record(memberId))?.heldBefore ?? 0;
    },
  };
}

function toRow(e: MaskanEvent) {
  return {
    id: e.id,
    organizerId: e.organizerId,
    title: e.title,
    description: e.description,
    city: e.city,
    area: e.area,
    meetingPoint: e.meetingPoint,
    date: e.date,
    startTime: e.startTime,
    endTime: e.endTime ?? null,
    languages: e.languages,
    category: e.category,
    capacity: e.capacity,
    price: e.price,
    approval: e.approval,
    state: e.state,
    rejectionReason: e.rejectionReason ?? null,
    rejectedBy: e.rejectedBy ?? null,
    cardImage: e.cardImage ?? null,
    bannerImage: e.bannerImage ?? null,
    createdAt: new Date(e.createdAt),
  };
}

function toRsvpRow(r: Rsvp, position: number) {
  return {
    eventId: r.eventId,
    memberId: r.memberId,
    status: r.status,
    at: new Date(r.at),
    checkedIn: r.checkedIn ?? null,
    askStillComing: r.askStillComing ?? false,
    position,
  };
}

function toEvent(row: EventRow): MaskanEvent {
  return {
    id: row.id,
    organizerId: row.organizerId,
    title: row.title,
    description: row.description,
    city: row.city,
    area: row.area,
    meetingPoint: row.meetingPoint,
    date: row.date,
    startTime: row.startTime,
    ...(row.endTime ? { endTime: row.endTime } : {}),
    languages: row.languages,
    category: row.category,
    capacity: row.capacity,
    price: row.price,
    approval: row.approval,
    state: row.state,
    ...(row.rejectionReason ? { rejectionReason: row.rejectionReason } : {}),
    ...(row.rejectedBy ? { rejectedBy: row.rejectedBy } : {}),
    ...(row.cardImage ? { cardImage: row.cardImage } : {}),
    ...(row.bannerImage ? { bannerImage: row.bannerImage } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

function toRsvp(row: RsvpRow): Rsvp {
  return {
    eventId: row.eventId,
    memberId: row.memberId,
    status: row.status,
    at: row.at.toISOString(),
    ...(row.checkedIn !== null ? { checkedIn: row.checkedIn } : {}),
    ...(row.askStillComing ? { askStillComing: true } : {}),
  };
}
