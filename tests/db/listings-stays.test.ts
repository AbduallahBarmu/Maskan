import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { sampleListingRecords } from '@/server/db/sample';
import { addresses, otherGuestsDates, stays as sampleStays } from '@/server/db/sample/stays';
import { emptyDraft } from '@/lib/hosting-rules';
import { listingStore } from '@/server/store/listings';
import { NightsTaken, stayStore } from '@/server/store/stays';
import type { Stay } from '@/types/stay';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('the database listing store', () => {
  it('reads each listing as the sample data has it, both sides', async () => {
    for (const want of sampleListingRecords()) {
      const got = await listingStore().get(want.host.id);
      expect(got?.host, want.host.id).toEqual(want.host);
      expect(got?.listing, want.host.id).toEqual(want.listing);
      expect(got?.removed).toBe(false);
    }
  });

  it('lists a host’s own listings and keeps the address apart', async () => {
    const maryam = await listingStore().forHost('member-maryam');
    expect(maryam.map((r) => r.host.id).sort()).toEqual(['hl-second-room', 'room-near-university']);
    expect(await listingStore().address('room-near-university')).toBe(
      addresses['room-near-university'],
    );
  });

  it('saves a new draft, publishes it and removes it', async () => {
    const created = await listingStore().create('member-sena', emptyDraft());
    expect((await listingStore().get(created.id))?.host).toMatchObject({
      hostId: 'member-sena',
      state: 'draft',
      stepsDone: 0,
    });
    const draft = { ...emptyDraft(), title: 'Quiet room', roomType: 'private' as const };
    await listingStore().update(created.id, { draft, stepsDone: 2, submittedAt: null });
    expect((await listingStore().get(created.id))?.host).toMatchObject({
      draft: { title: 'Quiet room' },
      stepsDone: 2,
    });
    await listingStore().publish(created.id, new Date());
    const live = await listingStore().get(created.id);
    expect(live?.host).toMatchObject({ state: 'live', listingId: created.id });
    // No address yet: it has no public page until it has one (Phase 4).
    expect(live?.listing).toBeUndefined();
    await listingStore().remove(created.id);
    expect((await listingStore().get(created.id))?.removed).toBe(true);
    expect(
      (await listingStore().forHost('member-sena')).some((r) => r.host.id === created.id),
    ).toBe(false);
  });

  it('closes and opens days on the calendar', async () => {
    await listingStore().setClosed('room-near-university', '2027-06-01', true);
    await listingStore().setClosed('room-near-university', '2027-06-02', true);
    expect((await listingStore().get('room-near-university'))?.host.draft.closedDates).toEqual([
      '2027-06-01',
      '2027-06-02',
    ]);
    await listingStore().setClosed('room-near-university', '2027-06-01', false);
    expect((await listingStore().get('room-near-university'))?.host.draft.closedDates).toEqual([
      '2027-06-02',
    ]);
  });
});

describe('the database stay store', () => {
  it('reads each stay as the sample data has it', async () => {
    for (const want of sampleStays) {
      expect(await stayStore().get(want.id), want.id).toEqual(want);
    }
    expect(await stayStore().heldNights('guesthouse-sultanahmet')).toEqual(
      otherGuestsDates.map(({ checkIn, checkOut }) => ({ checkIn, checkOut })),
    );
  });

  const request = (over: Partial<Stay>): Stay => ({
    id: crypto.randomUUID(),
    reference: `MSK-T${Math.floor(Math.random() * 1e6)}`,
    listingId: 'family-spare-room',
    guestId: 'member-layla',
    checkIn: '2027-08-10',
    checkOut: '2027-08-14',
    guests: 1,
    message: 'Salam',
    status: 'requested',
    instant: false,
    sentAt: new Date().toISOString(),
    shareWithContacts: false,
    ...over,
  });

  it('confirms a request and holds its nights: a second stay on them is refused', async () => {
    const first = request({});
    await stayStore().insert(first);
    const confirmedAt = new Date().toISOString();
    await stayStore().update(first.id, { status: 'confirmed', confirmedAt, expiresAt: undefined });
    expect(await stayStore().get(first.id)).toMatchObject({ status: 'confirmed', confirmedAt });

    const second = request({ checkIn: '2027-08-12', checkOut: '2027-08-16' });
    await stayStore().insert(second);
    await expect(
      stayStore().update(second.id, { status: 'confirmed', confirmedAt }),
    ).rejects.toBeInstanceOf(NightsTaken);
    expect((await stayStore().get(second.id))?.status).toBe('requested');

    // Cancelling gives the nights back.
    await stayStore().update(first.id, { status: 'cancelledByGuest' });
    await stayStore().update(second.id, { status: 'confirmed', confirmedAt });
    expect((await stayStore().get(second.id))?.status).toBe('confirmed');
  });

  it('keeps a question, an arrival and agreed terms', async () => {
    const stay = request({ checkIn: '2027-09-01', checkOut: '2027-09-03' });
    await stayStore().insert(stay);
    const askedAt = new Date().toISOString();
    await stayStore().update(stay.id, {
      status: 'question',
      question: { text: 'Who else lives there?', askedAt },
      clockRestarted: true,
    });
    await stayStore().update(stay.id, {
      status: 'confirmed',
      confirmedAt: askedAt,
      question: { text: 'Who else lives there?', askedAt, answer: 'My sister' },
    });
    await stayStore().update(stay.id, { arrivedAt: askedAt, termsAgreed: { guest: askedAt } });
    expect(await stayStore().get(stay.id)).toMatchObject({
      status: 'confirmed',
      clockRestarted: true,
      question: { answer: 'My sister' },
      arrivedAt: askedAt,
      termsAgreed: { guest: askedAt },
    });
  });

  it('gives each booking a new reference', async () => {
    const reference = await stayStore().newReference();
    expect(reference).toMatch(/^MSK-\d{4}$/);
    expect((await stayStore().all()).some((s) => s.reference === reference)).toBe(false);
  });
});
