import { matchesSearch, nightlyUsd, type StaySearch } from '@/lib/listings';
import { overlaps } from '@/lib/stay-rules';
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

/** One stored photo of a listing. Pending until a moderator approves the listing with it. */
export interface StoredPhoto {
  id: string;
  listingId: string;
  /** Folder of its sizes in file storage, or a site path for sample photos. */
  storageKey: string;
  position: number;
  status: 'pending' | 'approved' | 'rejected';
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
  /**
   * Live listings that match, oldest first: just their ids and hosts, so the service can
   * leave out hidden hosts before loading them. `now` decides which stays still hold nights.
   */
  search(search: StaySearch, now: Date): Promise<Array<{ id: string; hostId: string }>>;
  /** These listings, in the given order's set (oldest first). */
  records(ids: readonly string[]): Promise<ListingRecord[]>;
  /** The dearest dollar price a night among live listings in the city; 0 if none. */
  maxNightlyUsd(city: string): Promise<number>;
  get(id: string): Promise<ListingRecord | undefined>;
  /** Her listings, removed ones left out. */
  forHost(hostId: string): Promise<ListingRecord[]>;
  create(hostId: string, draft: ListingDraft): Promise<HostListing>;
  /** A removed listing is left as it is. */
  update(id: string, patch: ListingPatch): Promise<void>;
  /**
   * A moderator approved it: the host's draft becomes what guests see, and it is live.
   * Its photos take the draft's order; stored photos she removed are dropped, and their
   * storage folders returned so the files can be deleted. A removed listing stays removed.
   */
  publish(id: string, now: Date): Promise<{ droppedPhotos: string[] }>;
  /** Every stored photo of a listing, in order. */
  photos(listingId: string): Promise<StoredPhoto[]>;
  photo(photoId: string): Promise<StoredPhoto | undefined>;
  /** A new photo she uploaded: pending, after the others. */
  addPhoto(listingId: string, photo: { id: string; storageKey: string }): Promise<void>;
  removePhoto(photoId: string): Promise<void>;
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
  const stored: StoredPhoto[] = [];
  // Live and public: what search can show. The memory store knows closed days, not stays.
  const live = () =>
    records.flatMap((r) => (r.listing && !r.removed && r.host.state === 'live' ? [r] : []));
  return {
    async all() {
      return records;
    },
    async search(search) {
      return live()
        .filter((r) => r.listing && matchesSearch(r.listing, search))
        .filter(
          (r) =>
            !search.dates ||
            !r.host.draft.closedDates.some((day) =>
              overlaps(search.dates!, { checkIn: day, checkOut: addDay(day) }),
            ),
        )
        .map((r) => ({ id: r.host.id, hostId: r.host.hostId }));
    },
    async records(ids) {
      return records.filter((r) => ids.includes(r.host.id));
    },
    async maxNightlyUsd(city) {
      const prices = live().flatMap((r) =>
        r.listing && r.listing.city.toLowerCase() === city.toLowerCase()
          ? (nightlyUsd(r.listing.price) ?? [])
          : [],
      );
      return Math.max(0, ...prices);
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
      if (record.removed) return;
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) delete (record.host as unknown as Record<string, unknown>)[key];
        else (record.host as unknown as Record<string, unknown>)[key] = value;
      }
    },
    async publish(id) {
      const record = find(id);
      if (!record) throw new Error(`No listing ${id}`);
      if (record.removed) return { droppedPhotos: [] };
      record.host.state = 'live';
      const order = record.host.draft.photos;
      const mine = stored.filter((p) => p.listingId === id);
      if (!mine.some((p) => order.includes(p.id))) return { droppedPhotos: [] };
      const dropped = mine.filter((p) => !order.includes(p.id));
      for (const photo of dropped) stored.splice(stored.indexOf(photo), 1);
      for (const photo of mine.filter((p) => order.includes(p.id))) {
        photo.position = order.indexOf(photo.id);
        photo.status = 'approved';
      }
      return { droppedPhotos: dropped.map((p) => p.storageKey) };
    },
    async photos(listingId) {
      return stored
        .filter((p) => p.listingId === listingId)
        .sort((a, b) => a.position - b.position);
    },
    async photo(photoId) {
      return stored.find((p) => p.id === photoId);
    },
    async addPhoto(listingId, photo) {
      const last = Math.max(
        -1,
        ...stored.filter((p) => p.listingId === listingId).map((p) => p.position),
      );
      stored.push({ ...photo, listingId, position: last + 1, status: 'pending' });
    },
    async removePhoto(photoId) {
      const at = stored.findIndex((p) => p.id === photoId);
      if (at >= 0) stored.splice(at, 1);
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

function addDay(iso: string): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}
