import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import * as t from '@/server/db/schema';
import { stays as sampleStays } from '@/server/db/sample/stays';
import { seed } from '@/server/db/seed';
import { addDays } from '@/lib/stay-rules';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

/** Postgres reports a broken rule as an error with a constraint name in its cause. */
async function refused(run: Promise<unknown>, constraint: string) {
  const error = await run.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).not.toBeNull();
  const cause = (error as { cause?: { constraint?: string } }).cause;
  expect(cause?.constraint).toBe(constraint);
}

describe('migrations and sample data', () => {
  it('builds every table from an empty database and loads the sample data', async () => {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(t.users);
    expect(count).toBeGreaterThan(10);
    const maryam = await db.query.profiles.findFirst({
      where: eq(t.profiles.userId, 'member-maryam'),
    });
    expect(maryam?.firstName).toBe('Maryam');
    const rooms = await db
      .select()
      .from(t.rooms)
      .where(eq(t.rooms.listingId, 'room-near-university'));
    expect(rooms).toHaveLength(1);
  });

  it('has PostGIS for maps', async () => {
    const result = await db.execute<{ metres: number }>(
      sql`select st_distance(st_point(28.9784, 41.0082)::geography, st_point(29.0275, 40.9909)::geography)::int as metres`,
    );
    // Fatih to Kadıköy, roughly 4.5 km.
    expect(result.rows[0].metres).toBeGreaterThan(3_000);
    expect(result.rows[0].metres).toBeLessThan(6_000);
  });
});

describe('rules the database protects (plan 4.2)', () => {
  const room = 'room-near-university-room';
  // The sample data dates its upcoming stays from today, so take the nights it holds
  // from the confirmed stay itself instead of fixed dates.
  const held = sampleStays.find((s) => s.id === 'stay-1042')!;

  it('never lets two bookings share a night in one room', async () => {
    await refused(
      db.insert(t.availability).values({
        roomId: room,
        during: `[${addDays(held.checkIn, 10)},${addDays(held.checkIn, 12)})`,
        reason: 'hostBlocked',
      }),
      'availability_no_overlap',
    );
  });

  it('lets a stay start on the day the last one ends', async () => {
    await db.insert(t.availability).values({
      roomId: room,
      during: `[${held.checkOut},${addDays(held.checkOut, 2)})`,
      reason: 'hostBlocked',
    });
  });

  it('refuses a check out before the check in', async () => {
    await refused(
      db.insert(t.bookingRequests).values({
        reference: 'MSK-9001',
        guestId: 'member-layla',
        listingId: 'room-near-university',
        checkIn: '2027-06-10',
        checkOut: '2027-06-09',
      }),
      'booking_requests_dates',
    );
  });

  it('needs an email or a phone for every account', async () => {
    await refused(db.insert(t.users).values({ id: 'user-nobody' }), 'users_contact');
  });

  it('treats emails the same whatever their capitals', async () => {
    await refused(db.insert(t.users).values({ email: 'LAYLA@maskan.com' }), 'users_email_unique');
  });

  it('refuses a price of zero: a free room has no amount', async () => {
    await refused(
      db.update(t.prices).set({ amount: '0' }).where(eq(t.prices.roomId, room)),
      'prices_positive',
    );
  });
});
