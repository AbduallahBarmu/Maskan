import { and, asc, count, eq, gte, inArray, isNull, lte, or, type SQL } from 'drizzle-orm';
import { addDays, isoDay } from '@/lib/stay-rules';
import { bookingReference } from '@/lib/booking-rules';
import type { Stay, StayStatus } from '@/types/stay';
import type { Db } from '../db/connect';
import { availability, bookingRequests, rooms, stays } from '../db/schema';
import { NightsTaken, type StayStore } from './stays';

type Request = typeof bookingRequests.$inferSelect;
type StayRow = typeof stays.$inferSelect;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Statuses that hold the room's nights. */
const HOLDS: StayStatus[] = ['confirmed', 'completed'];

/**
 * Stays as the app knows them: a booking request, with its stay once confirmed. A
 * confirmed stay holds its nights in `availability`, where the database itself refuses
 * two stays on one night in one room.
 */
export function databaseStayStore(db: () => Db): StayStore {
  async function read(where?: SQL) {
    const rows = await db()
      .select({ request: bookingRequests, stay: stays })
      .from(bookingRequests)
      .leftJoin(stays, eq(stays.requestId, bookingRequests.id))
      .where(where)
      .orderBy(asc(bookingRequests.sentAt));
    return rows.map((r) => toStay(r.request, r.stay));
  }

  return {
    all: () => read(),
    async get(id) {
      return (await read(eq(bookingRequests.id, id)))[0];
    },
    forGuest: (guestId) => read(eq(bookingRequests.guestId, guestId)),
    async forListings(ids) {
      const list = [...ids];
      return list.length === 0 ? [] : read(inArray(bookingRequests.listingId, list));
    },
    async insert(stay) {
      await nightsGuard(() =>
        db().transaction(async (tx) => {
          const [room] = await tx
            .select({ id: rooms.id })
            .from(rooms)
            .where(eq(rooms.listingId, stay.listingId));
          await tx.insert(bookingRequests).values({
            id: stay.id,
            reference: stay.reference,
            guestId: stay.guestId,
            listingId: stay.listingId,
            roomId: room?.id ?? null,
            checkIn: stay.checkIn,
            checkOut: stay.checkOut,
            guests: stay.guests,
            message: stay.message,
            status: stay.status,
            instant: stay.instant,
            sentAt: new Date(stay.sentAt),
            expiresAt: date(stay.expiresAt),
            confirmedAt: date(stay.confirmedAt),
            clockRestarted: !!stay.clockRestarted,
            shareWithContacts: stay.shareWithContacts,
          });
          if (stay.confirmedAt) await tx.insert(stays).values({ requestId: stay.id });
          if (HOLDS.includes(stay.status)) await holdNights(tx, stay.id);
        }),
      );
    },
    async update(id, patch) {
      await nightsGuard(() =>
        db().transaction(async (tx) => {
          const request: Partial<typeof bookingRequests.$inferInsert> = {};
          if ('status' in patch) request.status = patch.status;
          if ('expiresAt' in patch) request.expiresAt = date(patch.expiresAt);
          if ('confirmedAt' in patch) request.confirmedAt = date(patch.confirmedAt);
          if ('clockRestarted' in patch) request.clockRestarted = !!patch.clockRestarted;
          if ('shareWithContacts' in patch) {
            request.shareWithContacts = !!patch.shareWithContacts;
          }
          if ('declineReason' in patch) request.declineReason = patch.declineReason ?? null;
          if ('question' in patch) {
            request.questionText = patch.question?.text ?? null;
            request.questionAskedAt = date(patch.question?.askedAt);
            request.questionAnswer = patch.question?.answer ?? null;
          }
          if ('heldForReport' in patch) {
            request.heldForReportId = patch.heldForReport?.reportId ?? null;
            request.heldLeftMs = patch.heldForReport?.leftMs ?? null;
          }
          if (Object.keys(request).length > 0) {
            await tx.update(bookingRequests).set(request).where(eq(bookingRequests.id, id));
          }

          const stay: Partial<typeof stays.$inferInsert> = {};
          if ('arrivedAt' in patch) stay.arrivedAt = date(patch.arrivedAt);
          if ('remindedAt' in patch) stay.remindedAt = date(patch.remindedAt);
          if ('hostCancelReason' in patch) stay.hostCancelReason = patch.hostCancelReason ?? null;
          if ('termsAgreed' in patch) {
            stay.guestAgreedTermsAt = date(patch.termsAgreed?.guest);
            stay.hostAgreedTermsAt = date(patch.termsAgreed?.host);
          }
          if (patch.status === 'cancelledByGuest' || patch.status === 'cancelledByHost') {
            stay.cancelledBy = patch.status === 'cancelledByGuest' ? 'guest' : 'host';
            stay.cancelledAt = new Date();
          }
          if (patch.status === 'cancelledByMaskan') {
            // A request that was never confirmed has no stay row, and gets none.
            await tx
              .update(stays)
              .set({ cancelledBy: 'maskan', cancelledAt: new Date() })
              .where(eq(stays.requestId, id));
          }
          // A stay row exists from confirmation on; it carries arrival, cancelling, terms.
          const insert = tx.insert(stays).values({ requestId: id, ...stay });
          if (Object.keys(stay).length > 0) {
            await insert.onConflictDoUpdate({ target: stays.requestId, set: stay });
          } else if (patch.confirmedAt) {
            await insert.onConflictDoNothing();
          }

          if (patch.status && HOLDS.includes(patch.status)) await holdNights(tx, id);
          else if (patch.status) {
            await tx.delete(availability).where(eq(availability.requestId, id));
          }
        }),
      );
    },
    async dueForJobs(now) {
      const today = isoDay(now);
      return read(
        or(
          and(
            inArray(bookingRequests.status, ['requested', 'question']),
            lte(bookingRequests.expiresAt, now),
            isNull(bookingRequests.heldForReportId),
          ),
          and(
            eq(bookingRequests.status, 'confirmed'),
            isNull(stays.remindedAt),
            isNull(stays.arrivedAt),
            gte(bookingRequests.checkIn, today),
            lte(bookingRequests.checkIn, addDays(today, 2)),
          ),
        ),
      );
    },
    async heldNights(listingId) {
      const rows = await db()
        .select({ during: availability.during })
        .from(availability)
        .innerJoin(rooms, eq(rooms.id, availability.roomId))
        .where(
          and(
            eq(rooms.listingId, listingId),
            eq(availability.reason, 'booked'),
            isNull(availability.requestId),
          ),
        );
      return rows.map((r) => {
        const [checkIn, checkOut] = r.during.slice(1, -1).split(',');
        return { checkIn, checkOut };
      });
    },
    async newReference() {
      const [{ n }] = await db().select({ n: count() }).from(bookingRequests);
      for (let i = 0; ; i++) {
        const reference = bookingReference(1000 + (n + i) * 7 + Math.floor(Math.random() * 7));
        const [taken] = await db()
          .select({ id: bookingRequests.id })
          .from(bookingRequests)
          .where(eq(bookingRequests.reference, reference));
        if (!taken) return reference;
      }
    },
  };
}

/** Holds a stay's nights in its room, once. */
async function holdNights(tx: Tx, requestId: string): Promise<void> {
  const [held] = await tx
    .select({ id: availability.id })
    .from(availability)
    .where(eq(availability.requestId, requestId));
  if (held) return;
  const [request] = await tx
    .select()
    .from(bookingRequests)
    .where(eq(bookingRequests.id, requestId));
  if (!request?.roomId) return;
  await tx.insert(availability).values({
    roomId: request.roomId,
    during: `[${request.checkIn},${request.checkOut})`,
    reason: 'booked',
    requestId,
  });
}

/** The database's no-double-booking rule, as NightsTaken. */
async function nightsGuard(run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (error) {
    const code =
      (error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code;
    // 23P01: exclusion violation, the availability_no_overlap constraint.
    if (code === '23P01') throw new NightsTaken();
    throw error;
  }
}

function date(iso: string | undefined): Date | null {
  return iso ? new Date(iso) : null;
}

function toStay(r: Request, s: StayRow | null): Stay {
  const stay: Stay = {
    id: r.id,
    reference: r.reference,
    listingId: r.listingId,
    guestId: r.guestId,
    checkIn: r.checkIn,
    checkOut: r.checkOut,
    guests: r.guests,
    message: r.message,
    status: r.status,
    instant: r.instant,
    sentAt: r.sentAt.toISOString(),
    shareWithContacts: r.shareWithContacts,
  };
  if (r.expiresAt) stay.expiresAt = r.expiresAt.toISOString();
  if (r.confirmedAt) stay.confirmedAt = r.confirmedAt.toISOString();
  if (r.clockRestarted) stay.clockRestarted = true;
  if (r.questionText && r.questionAskedAt) {
    stay.question = { text: r.questionText, askedAt: r.questionAskedAt.toISOString() };
    if (r.questionAnswer) stay.question.answer = r.questionAnswer;
  }
  if (r.declineReason) stay.declineReason = r.declineReason;
  if (r.heldForReportId && r.heldLeftMs !== null) {
    stay.heldForReport = { reportId: r.heldForReportId, leftMs: r.heldLeftMs };
  }
  if (s?.arrivedAt) stay.arrivedAt = s.arrivedAt.toISOString();
  if (s?.remindedAt) stay.remindedAt = s.remindedAt.toISOString();
  if (s?.hostCancelReason) stay.hostCancelReason = s.hostCancelReason;
  if (s?.guestAgreedTermsAt || s?.hostAgreedTermsAt) {
    stay.termsAgreed = {};
    if (s.guestAgreedTermsAt) stay.termsAgreed.guest = s.guestAgreedTermsAt.toISOString();
    if (s.hostAgreedTermsAt) stay.termsAgreed.host = s.hostAgreedTermsAt.toISOString();
  }
  return stay;
}
