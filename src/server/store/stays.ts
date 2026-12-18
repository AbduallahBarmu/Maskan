import { bookingReference } from '@/lib/booking-rules';
import { addDays, isoDay, isWaiting } from '@/lib/stay-rules';
import type { Stay } from '@/types/stay';
import { getDb } from '../db/client';
import { withStayJobs } from '../jobs/scheduler';
import { databaseStayStore } from './stays-db';

/** Changes a service may make to a stay. A key set to `undefined` clears that field. */
export type StayPatch = Partial<
  Pick<
    Stay,
    | 'status'
    | 'expiresAt'
    | 'confirmedAt'
    | 'clockRestarted'
    | 'question'
    | 'arrivedAt'
    | 'remindedAt'
    | 'declineReason'
    | 'hostCancelReason'
    | 'heldForReport'
    | 'termsAgreed'
    | 'shareWithContacts'
  >
>;

/** Thrown when a confirmed stay would share a night with another one in the same room. */
export class NightsTaken extends Error {
  constructor() {
    super('Those nights are already taken.');
  }
}

/** Nights a room is held outside Maskan's own stays: other bookings, for instant book. */
export interface HeldNights {
  checkIn: string;
  checkOut: string;
}

/**
 * Where booking requests and stays are kept. The app uses the database (./stays-db.ts);
 * unit tests use the sample data in memory (memoryStayStore below).
 */
export interface StayStore {
  all(): Promise<Stay[]>;
  get(id: string): Promise<Stay | undefined>;
  forGuest(guestId: string): Promise<Stay[]>;
  forListings(listingIds: Iterable<string>): Promise<Stay[]>;
  /** Throws NightsTaken if it is confirmed and its nights are taken. */
  insert(stay: Stay): Promise<void>;
  /** Throws NightsTaken if it becomes confirmed and its nights are taken. */
  update(id: string, patch: StayPatch): Promise<void>;
  /**
   * Stays a timed job may have to act on now (the jobs sweep): waiting requests whose
   * clock ran out, and confirmed stays not yet reminded that check in within two days.
   */
  dueForJobs(now: Date): Promise<Stay[]>;
  /** Nights held on a listing by bookings outside Maskan's stays. */
  heldNights(listingId: string): Promise<HeldNights[]>;
  /** A booking reference no other stay has, MSK-####. */
  newReference(): Promise<string>;
}

let current: StayStore | undefined;

/** The database, unless a test chose another store. */
export function stayStore(): StayStore {
  // Every change also keeps its timed jobs in step (request clock, arrival reminder).
  current ??= withStayJobs(databaseStayStore(getDb));
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setStayStore(store: StayStore): void {
  current = store;
}

/** Stays in memory: the unit tests' store, and the shape both agree on. */
export function memoryStayStore(
  list: Stay[],
  held: Array<HeldNights & { listingId: string }> = [],
): StayStore {
  const confirmedOverlap = (stay: Stay) =>
    stay.status === 'confirmed' &&
    list.some(
      (other) =>
        other.id !== stay.id &&
        other.listingId === stay.listingId &&
        (other.status === 'confirmed' || other.status === 'completed') &&
        other.checkIn < stay.checkOut &&
        stay.checkIn < other.checkOut,
    );
  return {
    async all() {
      return list;
    },
    async get(id) {
      return list.find((s) => s.id === id);
    },
    async forGuest(guestId) {
      return list.filter((s) => s.guestId === guestId);
    },
    async forListings(ids) {
      const wanted = new Set(ids);
      return list.filter((s) => wanted.has(s.listingId));
    },
    async insert(stay) {
      if (confirmedOverlap(stay)) throw new NightsTaken();
      list.push(stay);
    },
    async update(id, patch) {
      const stay = list.find((s) => s.id === id);
      if (!stay) throw new Error(`No stay ${id}`);
      if (patch.status === 'confirmed' && confirmedOverlap({ ...stay, ...patch })) {
        throw new NightsTaken();
      }
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) delete (stay as unknown as Record<string, unknown>)[key];
        else (stay as unknown as Record<string, unknown>)[key] = value;
      }
    },
    async dueForJobs(now) {
      const soon = addDays(isoDay(now), 2);
      return list.filter((s) =>
        isWaiting(s.status)
          ? !!s.expiresAt && !s.heldForReport && Date.parse(s.expiresAt) <= now.getTime()
          : s.status === 'confirmed' &&
            !s.remindedAt &&
            !s.arrivedAt &&
            s.checkIn >= isoDay(now) &&
            s.checkIn <= soon,
      );
    },
    async heldNights(listingId) {
      return held.filter((h) => h.listingId === listingId);
    },
    async newReference() {
      const taken = new Set(list.map((s) => s.reference));
      for (let n = 1000 + list.length * 7; ; n += 7) {
        const reference = bookingReference(n);
        if (!taken.has(reference)) return reference;
      }
    },
  };
}
