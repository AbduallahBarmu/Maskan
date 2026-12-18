import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { addDays } from '@/lib/stay-rules';
import type { Amenity, HostListing, ListingDraft, ListingState } from '@/types/hosting';
import type { Listing, ListingPresentation } from '@/types/listing';
import type { Db } from '../db/connect';
import {
  availability,
  listingFeatures,
  listingLocations,
  listingPhotos,
  listings,
  prices,
  rooms,
} from '../db/schema';
import { memberStore } from './members';
import type { ListingRecord, ListingStore } from './listings';

type Row = typeof listings.$inferSelect;

const ROOM_TYPES = {
  private: 'Private room',
  shared: 'Shared room',
  entire: 'Entire place',
  suite: 'Guest suite',
};

/** Features that are amenities the host ticks; the rest (masjid minutes...) carry values. In the editor's order. */
const AMENITIES: readonly Amenity[] = [
  'prayerSpace',
  'halalKitchen',
  'wifi',
  'workspace',
  'washer',
  'noSmoking',
  'noAlcohol',
  'noPets',
  'separateBed',
  'femaleOnlyFloor',
  'familyFriendly',
];

/**
 * Listings as the app knows them, read from listings and the tables around it: its
 * address, first room and that room's price, first photo, features and closed days.
 * Every listing has one room for now (guesthouses with several rooms come in Phase 4).
 */
export function databaseListingStore(db: () => Db): ListingStore {
  async function records(where?: SQL): Promise<ListingRecord[]> {
    const rows = await db().select().from(listings).where(where).orderBy(asc(listings.createdAt));
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [locations, roomRows, photos, features, closed] = await Promise.all([
      db().select().from(listingLocations).where(inArray(listingLocations.listingId, ids)),
      db()
        .select({ room: rooms, price: prices })
        .from(rooms)
        .leftJoin(prices, eq(prices.roomId, rooms.id))
        .where(inArray(rooms.listingId, ids)),
      db()
        .select()
        .from(listingPhotos)
        .where(and(inArray(listingPhotos.listingId, ids), eq(listingPhotos.position, 0))),
      db().select().from(listingFeatures).where(inArray(listingFeatures.listingId, ids)),
      db()
        .select({ listingId: rooms.listingId, during: availability.during })
        .from(availability)
        .innerJoin(rooms, eq(rooms.id, availability.roomId))
        .where(and(inArray(rooms.listingId, ids), eq(availability.reason, 'hostBlocked'))),
    ]);
    const hosts = await memberStore().getMany(rows.map((r) => r.hostId));
    return rows.map((row) => {
      const closedDates = closed
        .filter((c) => c.listingId === row.id)
        .flatMap((c) => daysOf(c.during))
        .sort();
      const host = toHostListing(row, closedDates);
      const location = locations.find((l) => l.listingId === row.id);
      const room = roomRows.find((r) => r.room.listingId === row.id);
      const photo = photos.find((p) => p.listingId === row.id);
      const member = hosts.get(row.hostId);
      const feats = new Map(
        features.filter((f) => f.listingId === row.id).map((f) => [f.feature, f.value]),
      );
      const listing =
        row.publishedAt && location && room?.price && photo && member
          ? toListing(row, {
              city: location.city,
              neighbourhood: location.neighbourhood,
              maxGuests: room.room.maxGuests,
              price: room.price,
              photo,
              features: feats,
              host: member,
            })
          : undefined;
      return { host, listing, removed: row.status === 'removed' };
    });
  }

  async function roomOf(id: string): Promise<string> {
    const [room] = await db().select({ id: rooms.id }).from(rooms).where(eq(rooms.listingId, id));
    if (!room) throw new Error(`Listing ${id} has no room`);
    return room.id;
  }

  return {
    all: () => records(),
    async get(id) {
      return (await records(eq(listings.id, id)))[0];
    },
    async forHost(hostId) {
      return (await records(eq(listings.hostId, hostId))).filter((r) => !r.removed);
    },
    async create(hostId, draft) {
      const { closedDates, ...working } = draft;
      void closedDates;
      return db().transaction(async (tx) => {
        const [row] = await tx
          .insert(listings)
          .values({ hostId, draft: working, status: 'draft' })
          .returning();
        const [room] = await tx
          .insert(rooms)
          .values({ listingId: row.id, name: 'Room' })
          .returning({ id: rooms.id });
        await tx.insert(prices).values({ roomId: room.id, amount: null });
        return toHostListing(row, []);
      });
    },
    async update(id, patch) {
      const values: Partial<typeof listings.$inferInsert> = {};
      if (patch.state) values.status = patch.state;
      if (patch.draft) {
        const { closedDates, ...working } = patch.draft;
        void closedDates;
        values.draft = working;
      }
      if (patch.stepsDone !== undefined) values.stepsDone = patch.stepsDone;
      if (patch.fixes !== undefined) values.fixes = patch.fixes;
      if (patch.rejectionReason !== undefined) values.rejectionReason = patch.rejectionReason;
      if (patch.rejectedBy !== undefined) values.decidedBy = patch.rejectedBy;
      if (patch.submittedAt !== undefined) {
        values.submittedAt = patch.submittedAt ? new Date(patch.submittedAt) : null;
      }
      if (Object.keys(values).length === 0) return;
      await db().update(listings).set(values).where(eq(listings.id, id));
    },
    async publish(id, now) {
      await db().transaction(async (tx) => {
        const [row] = await tx.select().from(listings).where(eq(listings.id, id));
        if (!row) throw new Error(`No listing ${id}`);
        const d = row.draft;
        await tx
          .update(listings)
          .set({
            status: 'live',
            publishedAt: row.publishedAt ?? now,
            title: d.title,
            description: d.description,
            roomSummary: roomSummary(d) ?? row.roomSummary,
            stayType: d.roomType ?? row.stayType,
            homeType:
              d.womenOnly === 'scheduled'
                ? 'women-only-scheduled'
                : d.womenOnly === 'full'
                  ? 'women-only'
                  : row.homeType,
            whoLivesHere: d.whoLivesHere,
            quietHours: d.quietHours,
            guestHours: d.guestHours,
            pets: d.pets !== undefined ? d.pets !== 'none' : row.pets,
            cancellation: d.cancellation ?? row.cancellation,
            instantBook: d.booking === 'instant',
            trustedGuestsOnly: d.whoMayAsk === 'trusted',
            minNights: d.minNights,
            maxNights: d.maxNights,
          })
          .where(eq(listings.id, id));
        const [room] = await tx.select().from(rooms).where(eq(rooms.listingId, id));
        if (room) {
          if (d.bathroom) {
            await tx.update(rooms).set({ bathroom: d.bathroom }).where(eq(rooms.id, room.id));
          }
          await tx
            .update(prices)
            .set({
              amount: d.free || !d.amount ? null : String(d.amount),
              currency: d.currency,
              period: d.period,
            })
            .where(eq(prices.roomId, room.id));
        }
        const features = [
          ...(d.amenities ?? []).map((a) => ({ feature: a, value: 'yes' })),
          ...(d.masjidMinutes !== undefined
            ? [{ feature: 'masjidMinutes', value: String(d.masjidMinutes) }]
            : []),
          ...(d.transportMinutes !== undefined
            ? [{ feature: 'transportMinutes', value: String(d.transportMinutes) }]
            : []),
        ];
        if (features.length > 0) {
          await tx.delete(listingFeatures).where(eq(listingFeatures.listingId, id));
          await tx.insert(listingFeatures).values(features.map((f) => ({ listingId: id, ...f })));
        }
      });
    },
    async remove(id) {
      await db().update(listings).set({ status: 'removed' }).where(eq(listings.id, id));
    },
    async setClosed(id, date, closed) {
      const roomId = await roomOf(id);
      const during = `[${date},${addDays(date, 1)})`;
      if (closed) {
        await db().insert(availability).values({ roomId, during, reason: 'hostBlocked' });
      } else {
        await db()
          .delete(availability)
          .where(
            and(
              eq(availability.roomId, roomId),
              eq(availability.reason, 'hostBlocked'),
              sql`${availability.during} = ${during}::daterange`,
            ),
          );
      }
    },
    async address(id) {
      const [row] = await db()
        .select({ address: listingLocations.address })
        .from(listingLocations)
        .where(eq(listingLocations.listingId, id));
      return row?.address;
    },
  };
}

function toHostListing(row: Row, closedDates: string[]): HostListing {
  return {
    id: row.id,
    hostId: row.hostId,
    // A removed listing is no longer the host's: it keeps the state it had.
    state: (row.status === 'removed' ? 'paused' : row.status) as ListingState,
    draft: { ...(row.draft as Omit<ListingDraft, 'closedDates'>), closedDates },
    listingId: row.publishedAt ? row.id : undefined,
    stepsDone: row.stepsDone,
    fixes: row.fixes ?? undefined,
    rejectionReason: row.rejectionReason ?? undefined,
    rejectedBy: row.decidedBy ?? undefined,
    submittedAt: row.submittedAt?.toISOString(),
  };
}

function toListing(
  row: Row,
  parts: {
    city: string;
    neighbourhood: string;
    maxGuests: number;
    price: typeof prices.$inferSelect;
    photo: typeof listingPhotos.$inferSelect;
    features: Map<string, string>;
    host: import('@/types/member').Member;
  },
): Listing {
  const p: ListingPresentation = row.presentation ?? {
    keys: [],
    hostLanguages: [],
    mapArea: { x: 50, y: 50 },
  };
  return {
    id: row.id,
    title: row.title,
    city: parts.city,
    neighbourhood: parts.neighbourhood,
    roomSummary: row.roomSummary,
    stayType: row.stayType ?? undefined,
    homeType: row.homeType ?? 'women-only',
    instantBook: row.instantBook,
    price: {
      amount: parts.price.amount === null ? null : Number(parts.price.amount),
      currency: parts.price.currency,
      period: parts.price.period,
    },
    host: {
      memberId: row.hostId,
      firstName: parts.host.firstName,
      names: p.hostNames,
      photo: parts.host.photo,
      tier: parts.host.tier,
      checkedOn: parts.host.checkedOn ?? '',
      wearsHijab: parts.host.wearsHijab ?? false,
      completedStays: parts.host.completedStays,
    },
    photo: { src: parts.photo.storageKey, alt: parts.photo.alt },
    keys: p.keys,
    hostLanguages: p.hostLanguages,
    masjidMinutes: Number(parts.features.get('masjidMinutes') ?? 0),
    ...(parts.features.has('transportMinutes') && {
      transportMinutes: Number(parts.features.get('transportMinutes')),
    }),
    prayerSpace: parts.features.has('prayerSpace'),
    halalKitchen: parts.features.has('halalKitchen'),
    pets: row.pets,
    amenities: AMENITIES.filter((a) => parts.features.has(a)),
    maxNights: row.maxNights,
    mapArea: p.mapArea,
    availableFrom:
      row.availableFrom ?? (row.publishedAt ?? row.createdAt).toISOString().slice(0, 10),
    maxGuests: parts.maxGuests,
    cancellation: row.cancellation,
    details: p.details,
  };
}

function roomSummary(d: Omit<ListingDraft, 'closedDates'>): string | undefined {
  if (!d.roomType) return undefined;
  const room = ROOM_TYPES[d.roomType];
  return d.bathroom ? `${room} · ${d.bathroom} bathroom` : room;
}

/** The days in a `[from,to)` daterange, as ISO dates. */
function daysOf(range: string): string[] {
  const [from, to] = range.slice(1, -1).split(',');
  const days: string[] = [];
  for (let day = from; day < to; day = addDays(day, 1)) days.push(day);
  return days;
}
