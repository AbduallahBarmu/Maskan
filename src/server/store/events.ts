import type { MaskanEvent, Rsvp } from '@/types/event';
import { getDb } from '../db/client';
import { databaseEventStore } from './events-db';

/**
 * Events, the women's answers to them (RSVPs, in the order given), and each woman's
 * no-shows. A service reads, changes and saves: an event, or one event's RSVPs, whole.
 */
export interface EventStore {
  /** Every event, in any state, oldest first. */
  all(): Promise<MaskanEvent[]>;
  get(id: string): Promise<MaskanEvent | undefined>;
  insert(event: MaskanEvent): Promise<void>;
  save(event: MaskanEvent): Promise<void>;
  /** One event's RSVPs, or every RSVP, in the order given. */
  rsvps(eventId?: string): Promise<Rsvp[]>;
  rsvpsOf(memberId: string): Promise<Rsvp[]>;
  /** Writes one event's RSVPs as they are now. */
  saveRsvps(eventId: string, list: Rsvp[]): Promise<void>;
  /** Her answers go when she closes her account. */
  deleteRsvpsOf(memberId: string): Promise<void>;
  noShows(memberId: string): Promise<number>;
  addNoShows(memberIds: string[]): Promise<void>;
  /** Events she held before Maskan counted them, for the first-two-reviewed rule. */
  heldBefore(memberId: string): Promise<number>;
}

let current: EventStore | undefined;

export function eventStore(): EventStore {
  current ??= databaseEventStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setEventStore(store: EventStore): void {
  current = store;
}

/** Events in memory: the unit tests' store, and the shape both agree on. */
export function memoryEventStore(
  list: MaskanEvent[],
  answers: Rsvp[],
  noShows: Record<string, number> = {},
  heldBefore: Record<string, number> = {},
): EventStore {
  return {
    async all() {
      return list;
    },
    async get(id) {
      return list.find((e) => e.id === id);
    },
    async insert(event) {
      list.push(event);
    },
    async save(event) {
      const i = list.findIndex((e) => e.id === event.id);
      if (i >= 0) list[i] = event;
    },
    async rsvps(eventId) {
      return eventId === undefined ? answers : answers.filter((r) => r.eventId === eventId);
    },
    async rsvpsOf(memberId) {
      return answers.filter((r) => r.memberId === memberId);
    },
    async saveRsvps(eventId, next) {
      const kept = answers.filter((r) => r.eventId !== eventId);
      answers.splice(0, answers.length, ...kept, ...next);
    },
    async deleteRsvpsOf(memberId) {
      const kept = answers.filter((r) => r.memberId !== memberId);
      answers.splice(0, answers.length, ...kept);
    },
    async noShows(memberId) {
      return noShows[memberId] ?? 0;
    },
    async addNoShows(memberIds) {
      for (const id of memberIds) noShows[id] = (noShows[id] ?? 0) + 1;
    },
    async heldBefore(memberId) {
      return heldBefore[memberId] ?? 0;
    },
  };
}
