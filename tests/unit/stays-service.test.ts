import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BookingRequestInput } from '@/lib/booking-rules';
import { addDays, isoDay } from '@/lib/stay-rules';
import { sampleListingRecords } from '@/server/db/sample';
import { members } from '@/server/db/sample/members';
import { addresses } from '@/server/db/sample/stays';
import { memoryListingStore, setListingStore } from '@/server/store/listings';
import {
  answerQuestion,
  book,
  cancel,
  getStay,
  getStays,
  getTakenNights,
  withdraw,
} from '@/server/services/stays';

const layla = members.find((m) => m.id === 'member-layla')!;
const now = new Date();
/** A day counted from today, as the sample data dates its rooms and stays. */
const day = (n: number) => addDays(isoDay(now), n);

const input: BookingRequestInput = {
  listingId: 'room-near-university',
  checkIn: day(115),
  checkOut: day(176),
  guests: 1,
  message: 'Salam!',
  shareWithContacts: true,
  acceptRules: true,
};

describe('book', () => {
  it('sends a request with a 24-hour clock and lists it in her stays', async () => {
    const result = await book(layla, input, now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.reference).toMatch(/^MSK-\d{4}$/);
    const hours = (Date.parse(result.expiresAt!) - now.getTime()) / 3_600_000;
    expect(hours).toBeCloseTo(24, 5);
    const view = await getStay(layla.id, result.stayId, now);
    expect(view?.status).toBe('requested');
    expect(view?.address).toBeUndefined();
  });

  it('confirms an instant booking at once and shows the address', async () => {
    const result = await book(
      layla,
      {
        ...input,
        listingId: 'guesthouse-sultanahmet',
        checkIn: day(134),
        checkOut: day(136),
        message: '',
      },
      now,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.expiresAt).toBeUndefined();
    const view = await getStay(layla.id, result.stayId, now);
    expect(view?.status).toBe('confirmed');
    expect(view?.address).toContain('Sultanahmet');
  });

  it('offers other dates when someone booked first', async () => {
    const result = await book(
      layla,
      {
        ...input,
        listingId: 'guesthouse-sultanahmet',
        // Another guest has these nights in the sample data.
        checkIn: addDays(isoDay(now), 105),
        checkOut: addDays(isoDay(now), 107),
      },
      now,
    );
    expect(result).toEqual({
      ok: false,
      reason: 'datesTaken',
      freeDates: { checkIn: addDays(isoDay(now), 107), checkOut: addDays(isoDay(now), 109) },
    });
  });

  it('refuses a member who is not verified yet', async () => {
    expect(await book({ ...layla, tier: 'pending' }, input, now)).toEqual({
      ok: false,
      reason: 'notVerified',
    });
  });

  describe('a host who takes Trusted guests only (D-17)', () => {
    const trustedOnly = (only: boolean) =>
      setListingStore(
        memoryListingStore(
          sampleListingRecords().map((r) =>
            r.listing && r.host.id === input.listingId
              ? { ...r, listing: { ...r.listing, trustedGuestsOnly: only } }
              : r,
          ),
          addresses,
        ),
      );
    beforeAll(() => trustedOnly(true));
    afterAll(() => trustedOnly(false));

    it('turns away a verified guest who is not Trusted, and books nothing', async () => {
      const before = (await getStays(layla.id, now)).length;
      expect(await book({ ...layla, tier: 'verified' }, input, now)).toEqual({
        ok: false,
        reason: 'trustedOnly',
      });
      expect((await getStays(layla.id, now)).length).toBe(before);
    });

    it('takes a Trusted guest', async () => {
      const result = await book(
        { ...layla, tier: 'trusted' },
        { ...input, checkIn: day(195), checkOut: day(226) },
        now,
      );
      expect(result.ok).toBe(true);
    });
  });

  it('needs a message for a request, not for an instant booking', async () => {
    const result = await book(layla, { ...input, message: ' ' }, now);
    expect(result).toEqual({ ok: false, reason: 'invalid', errors: { message: 'required' } });
  });
});

describe('changing a stay', () => {
  it('lets her withdraw a waiting request, once', async () => {
    expect(await withdraw(layla.id, 'stay-1057', now)).toEqual({ ok: true });
    expect((await getStay(layla.id, 'stay-1057', now))?.status).toBe('withdrawn');
    expect(await withdraw(layla.id, 'stay-1057', now)).toEqual({ ok: false, reason: 'notAllowed' });
  });

  it('restarts the clock once when she answers a question', async () => {
    expect(await answerQuestion(layla.id, 'stay-1063', '  ', now)).toEqual({
      ok: false,
      reason: 'empty',
    });
    expect(await answerQuestion(layla.id, 'stay-1063', 'Yes, at 20:00.', now)).toEqual({
      ok: true,
    });
    const view = await getStay(layla.id, 'stay-1063', now);
    expect(view?.status).toBe('requested');
    expect(view?.stay.clockRestarted).toBe(true);
    expect(view?.stay.question?.answer).toBe('Yes, at 20:00.');
  });

  it('cancels a confirmed stay but not a past one', async () => {
    expect(await cancel(layla.id, 'stay-0988', '', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(await cancel(layla.id, 'stay-1042', 'Sorry Maryam.', now)).toEqual({ ok: true });
    expect((await getStay(layla.id, 'stay-1042', now))?.status).toBe('cancelledByGuest');
  });

  it('never shows another member her stays', async () => {
    expect(await getStay('member-zeynep', 'stay-1071', now)).toBeNull();
    expect(await withdraw('member-zeynep', 'stay-1063', now)).toEqual({
      ok: false,
      reason: 'notFound',
    });
    expect(await getStays('member-zeynep', now)).toEqual([]);
  });

  it('expires the old unanswered request', async () => {
    expect((await getStay(layla.id, 'stay-1009', now))?.status).toBe('expired');
  });
});

describe('the public calendar', () => {
  it('shows confirmed nights as taken, not requests, and says nothing about who', async () => {
    const dates = { checkIn: day(300), checkOut: day(303) };
    const booked = { ...input, ...dates, listingId: 'guesthouse-sultanahmet', message: '' };
    expect((await book(layla, booked, now)).ok).toBe(true);
    expect((await book(layla, { ...input, ...dates }, now)).ok).toBe(true);
    // Booked at once: taken. Only asked for: still free. And just the dates, not who or why.
    expect(await getTakenNights('guesthouse-sultanahmet', now)).toContainEqual(dates);
    const asked = await getTakenNights('room-near-university', now);
    expect(asked.some((r) => r.checkIn < dates.checkOut && r.checkOut > dates.checkIn)).toBe(false);
  });
});
