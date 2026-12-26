import {
  and,
  asc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  notExists,
  sql,
  type SQL,
} from 'drizzle-orm';
import { LONG_TERM_NIGHTS, NEAR_MINUTES, type QuickFilter, type StaySearch } from '@/lib/listings';
import { photoSrc } from '@/lib/photo-rules';
import { countryOf, isStayCity } from '@/lib/places';
import { addDays, isoDay } from '@/lib/stay-rules';
import { AMENITIES, type HostListing, type ListingDraft, type ListingState } from '@/types/hosting';
import type { Listing, ListingPresentation } from '@/types/listing';
import type { Db } from '../db/connect';
import {
  availability,
  bookingRequests,
  listingAmenities,
  listingLocations,
  listingPhotos,
  listings,
  prices,
  profiles,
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

/**
 * Listings as the app knows them, read from listings and the tables around it: its
 * address, first room and that room's price, first photo, features and closed days.
 * Every listing has one room for now (guesthouses with several rooms come in Phase 4).
 */
export function databaseListingStore(db: () => Db): ListingStore {
  async function records(where?: SQL): Promise<ListingRecord[]> {
    const rows = await db()
      .select()
      .from(listings)
      .where(where)
      .orderBy(asc(listings.createdAt), asc(listings.id));
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [locations, roomRows, photos, ticked, closed] = await Promise.all([
      db().select().from(listingLocations).where(inArray(listingLocations.listingId, ids)),
      db()
        .select({ room: rooms, price: prices })
        .from(rooms)
        .leftJoin(prices, eq(prices.roomId, rooms.id))
        .where(inArray(rooms.listingId, ids)),
      db()
        .select()
        .from(listingPhotos)
        .where(and(inArray(listingPhotos.listingId, ids), eq(listingPhotos.status, 'approved')))
        .orderBy(asc(listingPhotos.position)),
      db().select().from(listingAmenities).where(inArray(listingAmenities.listingId, ids)),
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
      const location = locations.find((l) => l.listingId === row.id);
      const host = toHostListing(row, closedDates, location);
      const room = roomRows.find((r) => r.room.listingId === row.id);
      const approved = photos.filter((p) => p.listingId === row.id);
      const photo = approved[0];
      const member = hosts.get(row.hostId);
      const amenities = new Set(ticked.filter((a) => a.listingId === row.id).map((a) => a.amenity));
      const listing =
        row.publishedAt && location && room?.price && photo && member
          ? toListing(row, {
              city: location.city,
              neighbourhood: location.neighbourhood,
              maxGuests: room.room.maxGuests,
              price: room.price,
              photos: approved,
              amenities,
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
    async search(search, now) {
      const rows = await db()
        .select({ id: listings.id, hostId: listings.hostId })
        .from(listings)
        .innerJoin(listingLocations, eq(listingLocations.listingId, listings.id))
        .innerJoin(rooms, eq(rooms.listingId, listings.id))
        .innerJoin(prices, eq(prices.roomId, rooms.id))
        .innerJoin(profiles, eq(profiles.userId, listings.hostId))
        .where(and(...searchConditions(search, isoDay(now))))
        .orderBy(asc(listings.createdAt), asc(listings.id));
      return rows;
    },
    async records(ids) {
      return ids.length === 0 ? [] : records(inArray(listings.id, [...ids]));
    },
    async maxNightlyUsd(city) {
      const [row] = await db()
        .select({ max: sql<string | null>`max(${nightlyUsd})` })
        .from(listings)
        .innerJoin(listingLocations, eq(listingLocations.listingId, listings.id))
        .innerJoin(rooms, eq(rooms.listingId, listings.id))
        .innerJoin(prices, eq(prices.roomId, rooms.id))
        .innerJoin(profiles, eq(profiles.userId, listings.hostId))
        .where(and(...searchConditions({ city, quick: [], stayTypes: [], price: null }, '')));
      return row?.max === null || row?.max === undefined ? 0 : Number(row.max);
    },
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
      await db()
        .update(listings)
        .set(values)
        .where(and(eq(listings.id, id), ne(listings.status, 'removed')));
    },
    async publish(id, now) {
      return db().transaction(async (tx) => {
        // Held until this is saved, so a deletion at the same moment comes after it and wins.
        const [row] = await tx.select().from(listings).where(eq(listings.id, id)).for('update');
        if (!row) throw new Error(`No listing ${id}`);
        if (row.status === 'removed') return { droppedPhotos: [] };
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
        await tx
          .update(listings)
          .set({
            masjidMinutes: d.masjidMinutes ?? null,
            transportMinutes: d.transportMinutes ?? null,
          })
          .where(eq(listings.id, id));
        if (d.address && isStayCity(d.address.city)) {
          const where = {
            address: [d.address.street.trim(), d.address.neighbourhood.trim(), d.address.city].join(
              ', ',
            ),
            street: d.address.street.trim(),
            neighbourhood: d.address.neighbourhood.trim(),
            city: d.address.city,
            country: countryOf(d.address.city),
          };
          await tx
            .insert(listingLocations)
            .values({ listingId: id, ...where })
            .onConflictDoUpdate({ target: listingLocations.listingId, set: where });
        }
        const droppedPhotos = await orderPhotos(tx, id, d.photos ?? []);
        // What she ticks now is the whole list: unticking everything clears it.
        await tx.delete(listingAmenities).where(eq(listingAmenities.listingId, id));
        const ticked = AMENITIES.filter((a) => d.amenities?.includes(a));
        if (ticked.length > 0) {
          await tx
            .insert(listingAmenities)
            .values(ticked.map((amenity) => ({ listingId: id, amenity })));
        }
        return { droppedPhotos };
      });
    },
    async photos(listingId) {
      return db()
        .select()
        .from(listingPhotos)
        .where(eq(listingPhotos.listingId, listingId))
        .orderBy(asc(listingPhotos.position));
    },
    async photo(photoId) {
      const [row] = await db().select().from(listingPhotos).where(eq(listingPhotos.id, photoId));
      return row;
    },
    async addPhoto(listingId, photo) {
      // Two uploads finishing at once can pick the same next place: try again.
      for (let attempt = 0; ; attempt++) {
        try {
          await db()
            .insert(listingPhotos)
            .values({
              id: photo.id,
              listingId,
              storageKey: photo.storageKey,
              status: 'pending',
              position: sql`(select coalesce(max(${listingPhotos.position}), -1) + 1
                from ${listingPhotos} where ${listingPhotos.listingId} = ${listingId})`,
            });
          return;
        } catch (error) {
          if (attempt >= 4) throw error;
        }
      }
    },
    async removePhoto(photoId) {
      await db().delete(listingPhotos).where(eq(listingPhotos.id, photoId));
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

type Location = typeof listingLocations.$inferSelect;

/**
 * The host's side. A listing approved before the address step has no address in its
 * draft: it starts from the one guests' stays use, so editing it never loses it.
 */
function toHostListing(row: Row, closedDates: string[], location?: Location): HostListing {
  const draft = row.draft as Omit<ListingDraft, 'closedDates'>;
  const address =
    draft.address ??
    (location && isStayCity(location.city)
      ? {
          city: location.city,
          country: location.country ?? countryOf(location.city),
          neighbourhood: location.neighbourhood,
          street: location.street ?? '',
        }
      : undefined);
  return {
    id: row.id,
    hostId: row.hostId,
    // A removed listing is no longer the host's: it keeps the state it had.
    state: (row.status === 'removed' ? 'paused' : row.status) as ListingState,
    draft: { ...draft, ...(address && { address }), closedDates },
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
    /** Approved photos in order; the first is the cover. */
    photos: Array<typeof listingPhotos.$inferSelect>;
    amenities: ReadonlySet<string>;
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
    trustedGuestsOnly: row.trustedGuestsOnly,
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
    photo: { src: photoSrc(parts.photos[0], 'card'), alt: parts.photos[0].alt },
    // One photo is the cover alone: the listing page shows it from `photo`.
    ...(parts.photos.length > 1 && {
      gallery: parts.photos.map((p) => ({ src: photoSrc(p, 'large'), alt: p.alt })),
    }),
    keys: p.keys,
    hostLanguages: p.hostLanguages,
    ...(row.masjidMinutes !== null && { masjidMinutes: row.masjidMinutes }),
    ...(row.transportMinutes !== null && { transportMinutes: row.transportMinutes }),
    prayerSpace: parts.amenities.has('prayerSpace'),
    halalKitchen: parts.amenities.has('halalKitchen'),
    pets: row.pets,
    amenities: AMENITIES.filter((a) => parts.amenities.has(a)),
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

/** Dollars a night: a week is 7 nights and a month 30; free is 0; other currencies null. */
const nightlyUsd = sql`case
  when ${prices.amount} is null then 0
  when ${prices.currency} <> 'USD' then null
  else ${prices.amount} / case ${prices.period} when 'night' then 1 when 'week' then 7 else 30 end
end`;

const hasAmenity = (amenity: (typeof AMENITIES)[number]) =>
  exists(
    sql`(select 1 from ${listingAmenities} where ${listingAmenities.listingId} = ${listings.id}
      and ${listingAmenities.amenity} = ${amenity})`,
  );

/** Each pill as SQL; the same tests as quickFilterTests in src/lib/listings.ts. */
const QUICK: Record<QuickFilter, SQL> = {
  womenOnly: sql`${listings.homeType} = 'women-only'`,
  free: isNull(prices.amount),
  paid: isNotNull(prices.amount),
  masjid: lte(listings.masjidMinutes, NEAR_MINUTES),
  metro: lte(listings.transportMinutes, NEAR_MINUTES),
  // The languages the listing shows (its presentation), as the card does.
  arabic: sql`coalesce(${listings.presentation} -> 'hostLanguages', '[]'::jsonb) ? 'Arabic'`,
  noPets: eq(listings.pets, false),
  hijabi: eq(profiles.wearsHijab, true),
  familyFriendly: hasAmenity('familyFriendly'),
  longTerm: sql`${listings.maxNights} >= ${LONG_TERM_NIGHTS}`,
};

/**
 * Live, complete listings that match. With dates: no confirmed stay, no held nights and no
 * closed day between them, the same test booking uses (check out is a free night).
 */
function searchConditions(search: StaySearch, today: string): SQL[] {
  const where: SQL[] = [
    eq(listings.status, 'live'),
    isNotNull(listings.publishedAt),
    exists(
      sql`(select 1 from ${listingPhotos} where ${listingPhotos.listingId} = ${listings.id}
        and ${listingPhotos.status} = 'approved')`,
    ),
  ];
  if (search.city) where.push(sql`lower(${listingLocations.city}) = lower(${search.city})`);
  for (const key of search.quick) where.push(QUICK[key]);
  if (search.stayTypes.length > 0) where.push(inArray(listings.stayType, [...search.stayTypes]));
  if (search.price) {
    where.push(sql`${nightlyUsd} between ${search.price.min} and ${search.price.max}`);
  }
  if (search.dates) {
    const asked = sql`daterange(${search.dates.checkIn}::date, ${search.dates.checkOut}::date)`;
    where.push(
      notExists(
        sql`(select 1 from ${availability} join ${rooms} r on r.id = ${availability.roomId}
          where r.listing_id = ${listings.id} and ${availability.during} && ${asked}
          and (${availability.reason} = 'hostBlocked' or ${availability.requestId} is null))`,
      ),
      notExists(
        sql`(select 1 from ${bookingRequests} where ${bookingRequests.listingId} = ${listings.id}
          and ${bookingRequests.status} = 'confirmed' and ${bookingRequests.checkOut} > ${today}::date
          and daterange(${bookingRequests.checkIn}, ${bookingRequests.checkOut}) && ${asked})`,
      ),
    );
  }
  return where;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * On approval, stored photos take the draft's order and are approved; ones she removed are
 * deleted. A draft naming none of its stored photos (the sample listings) leaves them be.
 * Returns the storage folders of the deleted ones.
 */
async function orderPhotos(tx: Tx, listingId: string, order: readonly string[]): Promise<string[]> {
  const rows = await tx.select().from(listingPhotos).where(eq(listingPhotos.listingId, listingId));
  const kept = rows
    .filter((r) => order.includes(r.id))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  if (kept.length === 0) return [];
  const dropped = rows.filter((r) => !order.includes(r.id));
  if (dropped.length > 0) {
    await tx.delete(listingPhotos).where(
      inArray(
        listingPhotos.id,
        dropped.map((r) => r.id),
      ),
    );
  }
  // Out of the way of the one-photo-per-place index, then into the new order.
  await tx
    .update(listingPhotos)
    .set({ position: sql`${listingPhotos.position} + 100000` })
    .where(eq(listingPhotos.listingId, listingId));
  for (const [position, row] of kept.entries()) {
    await tx
      .update(listingPhotos)
      .set({ position, status: 'approved' })
      .where(eq(listingPhotos.id, row.id));
  }
  return dropped.map((r) => r.storageKey).filter((key) => !key.startsWith('/'));
}
