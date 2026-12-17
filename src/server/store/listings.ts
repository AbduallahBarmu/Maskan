import type { HostListing, ListingDraft, ListingState } from '@/types/hosting';
import type { Listing } from '@/types/listing';
import { getDb } from '../db/client';
import { databaseListingStore } from './listings-db';

/**
 * One listing, both sides of it: what its host works on, and what guests see once a
 * moderator approved it. A removed listing stays, so past stays keep their history.
 */
export interface ListingRecord {
  host: HostListing;
  /** The public listing: only once approved, and only with an address. */
  listing?: Listing;
  removed: boolean;
}

/** What services may change on the host's side. `null` clears a field. */
export interface ListingPatch {
  state?: ListingState;
  draft?: ListingDraft;
  stepsDone?: number;
  fixes?: string[] | null;
  rejectionReason?: string | null;
  rejectedBy?: string | null;
  submittedAt?: string | null;
}

/**
 * Where listings are kept. The app uses the database (./listings-db.ts); unit tests use
 * the sample data in memory (memoryListingStore below, set in tests/support/setup.ts).
 */
export interface ListingStore {
  /** Every listing, removed ones included. */
  all(): Promise<ListingRecord[]>;
  get(id: string): Promise<ListingRecord | undefined>;
  /** Her listings, removed ones left out. */
  forHost(hostId: string): Promise<ListingRecord[]>;
  create(hostId: string, draft: ListingDraft): Promise<HostListing>;
  update(id: string, patch: ListingPatch): Promise<void>;
  /** A moderator approved it: the host's draft becomes what guests see, and it is live. */
  publish(id: string, now: Date): Promise<void>;
  remove(id: string): Promise<void>;
  /** Days its host closed on her calendar. */
  setClosed(id: string, date: string, closed: boolean): Promise<void>;
  /** The exact address: only for its host and a guest with a confirmed stay. */
  address(id: string): Promise<string | undefined>;
}

let current: ListingStore | undefined;

/** The database, unless a test chose another store. */
export function listingStore(): ListingStore {
  current ??= databaseListingStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setListingStore(store: ListingStore): void {
  current = store;
}

/** Listings in memory: the unit tests' store, and the shape both agree on. */
export function memoryListingStore(
  records: ListingRecord[],
  addresses: Record<string, string> = {},
): ListingStore {
  const find = (id: string) => records.find((r) => r.host.id === id);
  return {
    async all() {
      return records;
    },
    async get(id) {
      return find(id);
    },
    async forHost(hostId) {
      return records.filter((r) => r.host.hostId === hostId && !r.removed);
    },
    async create(hostId, draft) {
      const host: HostListing = {
        id: `hl-${crypto.randomUUID().slice(0, 8)}`,
        hostId,
        state: 'draft',
        stepsDone: 0,
        draft,
      };
      records.push({ host, removed: false });
      return host;
    },
    async update(id, patch) {
      const record = find(id);
      if (!record) throw new Error(`No listing ${id}`);
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) delete (record.host as unknown as Record<string, unknown>)[key];
        else (record.host as unknown as Record<string, unknown>)[key] = value;
      }
    },
    async publish(id) {
      const record = find(id);
      if (!record) throw new Error(`No listing ${id}`);
      record.host.state = 'live';
    },
    async remove(id) {
      const record = find(id);
      if (record) record.removed = true;
    },
    async setClosed(id, date, closed) {
      const record = find(id);
      if (!record) throw new Error(`No listing ${id}`);
      const days = record.host.draft.closedDates.filter((d) => d !== date);
      record.host.draft.closedDates = closed ? [...days, date] : days;
    },
    async address(id) {
      return addresses[id];
    },
  };
}
