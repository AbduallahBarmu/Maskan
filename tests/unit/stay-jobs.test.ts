import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MASKAN_SENDER, stayThreadId } from '@/lib/message-rules';
import {
  localDay,
  missedArrival,
  reminderTime,
  shouldRemind,
  stayJobTimes,
  zonedTime,
} from '@/lib/stay-rules';
import { timeZoneOf } from '@/lib/places';
import { withStayJobs, type StayJobs } from '@/server/jobs/scheduler';
import {
  checkMissedArrivals,
  expireRequest,
  remindArrival,
  stableId,
  SYSTEM_ACTOR,
  sweepStays,
} from '@/server/services/stay-jobs';
import { adminStore } from '@/server/store/admin';
import { messageStore } from '@/server/store/messages';
import { memoryStayStore, stayStore } from '@/server/store/stays';
import type { Stay } from '@/types/stay';

// Sample listings, all in Istanbul (UTC+3 all year); each confirmed stay gets its own.
const LISTING = 'room-near-university';
const SENT = new Date('2027-01-05T09:00:00Z');

function request(overrides: Partial<Stay> = {}): Stay {
  const id = `job-${crypto.randomUUID()}`;
  return {
    id,
    reference: `MSK-${id.slice(-4)}`,
    listingId: LISTING,
    guestId: 'member-layla',
    checkIn: '2027-01-10',
    checkOut: '2027-01-12',
    guests: 1,
    message: '',
    status: 'requested',
    instant: false,
    sentAt: SENT.toISOString(),
    expiresAt: new Date(SENT.getTime() + 24 * 3600_000).toISOString(),
    shareWithContacts: false,
    ...overrides,
  };
}

async function notices(stay: Stay) {
  const thread = await messageStore().get(stayThreadId(stay.id));
  return (thread?.messages ?? []).filter((m) => m.senderId === MASKAN_SENDER);
}

async function logged(stay: Stay) {
  return (await adminStore().auditLog()).filter(
    (e) => e.about === stay.reference && e.staffId === SYSTEM_ACTOR,
  );
}

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

describe('the home clock', () => {
  it('sends the reminder at 10:00 the day before, by each city’s clock', () => {
    const at = (city: Parameters<typeof timeZoneOf>[0], checkIn: string) =>
      reminderTime(checkIn, timeZoneOf(city)).toISOString();
    expect(at('Istanbul', '2027-01-10')).toBe('2027-01-09T07:00:00.000Z');
    expect(at('Makkah', '2027-01-10')).toBe('2027-01-09T07:00:00.000Z');
    expect(at('London', '2027-01-10')).toBe('2027-01-09T10:00:00.000Z');
    expect(at('London', '2027-07-10')).toBe('2027-07-09T09:00:00.000Z');
    expect(at('Cairo', '2027-01-10')).toBe('2027-01-09T08:00:00.000Z');
  });

  it('keeps 10:00 on the day the clocks change', () => {
    // London moves to summer time on 28 March 2027 at 01:00 UTC.
    expect(zonedTime('2027-03-28', 10, 'Europe/London').toISOString()).toBe(
      '2027-03-28T09:00:00.000Z',
    );
    expect(zonedTime('2027-10-31', 10, 'Europe/London').toISOString()).toBe(
      '2027-10-31T10:00:00.000Z',
    );
  });

  it('knows the day by the home’s clock, not the server’s', () => {
    expect(localDay(new Date('2026-12-31T22:30:00Z'), 'Europe/Istanbul')).toBe('2027-01-01');
    expect(localDay(new Date('2026-12-31T22:30:00Z'), 'Europe/London')).toBe('2026-12-31');
  });

  it('has a clock only while the host has to answer, and a reminder only once', () => {
    const waiting = request();
    expect(stayJobTimes(waiting, 'UTC').clock?.toISOString()).toBe(waiting.expiresAt);
    const held = request({ heldForReport: { reportId: 'r', leftMs: 1000 } });
    expect(stayJobTimes(held, 'UTC').clock).toBeNull();
    const confirmed = request({ status: 'confirmed' });
    expect(stayJobTimes(confirmed, 'UTC')).toMatchObject({ clock: null });
    expect(stayJobTimes(confirmed, 'UTC').reminder).not.toBeNull();
    expect(
      stayJobTimes({ ...confirmed, remindedAt: SENT.toISOString() }, 'UTC').reminder,
    ).toBeNull();
    expect(
      stayJobTimes({ ...confirmed, arrivedAt: SENT.toISOString() }, 'UTC').reminder,
    ).toBeNull();
  });

  it('does not send a reminder on the day itself', () => {
    const stay = request({ status: 'confirmed' });
    expect(shouldRemind(stay, new Date('2027-01-09T21:00:00Z'), 'Europe/Istanbul')).toBe(false);
    expect(shouldRemind(stay, new Date('2027-01-09T20:59:00Z'), 'Europe/Istanbul')).toBe(true);
  });
});

describe('the 24-hour request clock', () => {
  it('expires the request only once 24 hours have passed, and tells both women once', async () => {
    const stay = request();
    await stayStore().insert(stay);

    vi.setSystemTime(new Date(SENT.getTime() + 24 * 3600_000 - 60_000));
    expect(await expireRequest(stay.id)).toBe('skipped');
    expect((await stayStore().get(stay.id))?.status).toBe('requested');

    vi.setSystemTime(new Date(SENT.getTime() + 24 * 3600_000));
    expect(await expireRequest(stay.id)).toBe('done');
    expect((await stayStore().get(stay.id))?.status).toBe('expired');
    // Run again, as a retried or late job would: nothing new.
    vi.setSystemTime(new Date(SENT.getTime() + 30 * 3600_000));
    expect(await expireRequest(stay.id)).toBe('done');
    const sent = await notices(stay);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ id: stableId(stay.id, 'expired'), sentAt: stay.expiresAt });
    expect(sent[0].body).toContain('10 Jan to 12 Jan');
    expect(sent[0].body).toContain('not answered within 24 hours');
    expect((await logged(stay)).map((e) => e.action)).toEqual(['expiredRequest']);
  });

  it('leaves a request the host answered, or one held for a report', async () => {
    const accepted = request({ status: 'confirmed', listingId: 'bright-room-by-the-sea' });
    const held = request({ heldForReport: { reportId: 'r', leftMs: 3600_000 } });
    await stayStore().insert(accepted);
    await stayStore().insert(held);
    vi.setSystemTime(new Date(SENT.getTime() + 48 * 3600_000));
    expect(await expireRequest(accepted.id)).toBe('skipped');
    expect(await expireRequest(held.id)).toBe('skipped');
    expect(await notices(held)).toHaveLength(0);
  });
});

describe('the day-before reminder', () => {
  it('goes to both at 10:00 Istanbul time the day before, once', async () => {
    const stay = request({
      status: 'confirmed',
      confirmedAt: SENT.toISOString(),
      listingId: 'family-spare-room',
    });
    await stayStore().insert(stay);

    vi.setSystemTime(new Date('2027-01-09T06:59:00Z'));
    expect(await remindArrival(stay.id)).toBe('skipped');
    vi.setSystemTime(new Date('2027-01-09T07:00:00Z'));
    expect(await remindArrival(stay.id)).toBe('done');
    vi.setSystemTime(new Date('2027-01-09T07:05:00Z'));
    expect(await remindArrival(stay.id)).toBe('done');

    const sent = await notices(stay);
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toContain('Layla');
    expect(sent[0].body).toContain('starts tomorrow, 10 Jan');
    expect((await stayStore().get(stay.id))?.remindedAt).toBe('2027-01-09T07:00:00.000Z');
    expect((await logged(stay)).map((e) => e.action)).toEqual(['remindedArrival']);
  });

  it('is not sent for a cancelled stay or after check in has begun', async () => {
    const cancelled = request({ status: 'cancelledByGuest' });
    const late = request({ status: 'confirmed', listingId: 'guesthouse-sultanahmet' });
    await stayStore().insert(cancelled);
    await stayStore().insert(late);
    vi.setSystemTime(new Date('2027-01-10T06:00:00Z')); // 09:00 on check-in day in Istanbul.
    expect(await remindArrival(cancelled.id)).toBe('skipped');
    expect(await remindArrival(late.id)).toBe('skipped');
  });
});

describe('the sweep', () => {
  it('catches up whatever is due, and only that', async () => {
    const overdue = request();
    const fresh = request({ sentAt: '2027-01-09T06:00:00Z', expiresAt: '2027-01-10T06:00:00Z' });
    const arriving = request({ status: 'confirmed' });
    for (const s of [overdue, fresh, arriving]) await stayStore().insert(s);
    vi.setSystemTime(new Date('2027-01-09T08:00:00Z'));
    const done = await sweepStays();
    expect(done.expired).toBeGreaterThanOrEqual(1);
    expect(done.reminded).toBeGreaterThanOrEqual(1);
    expect((await stayStore().get(overdue.id))?.status).toBe('expired');
    expect((await stayStore().get(fresh.id))?.status).toBe('requested');
    expect((await stayStore().get(arriving.id))?.remindedAt).toBeDefined();
    // A second sweep has nothing left for these.
    await sweepStays();
    expect(await notices(overdue)).toHaveLength(1);
    expect(await notices(arriving)).toHaveLength(1);
  });
});

describe('keeping jobs in step', () => {
  it('tells the jobs about every new and changed stay', async () => {
    const seen: string[] = [];
    const recorder: StayJobs = { stayChanged: async (s) => void seen.push(s.status) };
    const store = withStayJobs(memoryStayStore([]), () => recorder);
    const stay = request();
    await store.insert(stay);
    await store.update(stay.id, { status: 'confirmed', confirmedAt: SENT.toISOString() });
    await store.update(stay.id, { status: 'cancelledByGuest' });
    expect(seen).toEqual(['requested', 'confirmed', 'cancelledByGuest']);
  });

  it('never fails her action when a job cannot be scheduled', async () => {
    const broken: StayJobs = {
      stayChanged: async () => {
        throw new Error('database down');
      },
    };
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = withStayJobs(memoryStayStore([]), () => broken);
    const stay = request();
    await expect(store.insert(stay)).resolves.toBeUndefined();
    expect(await store.get(stay.id)).toBeDefined();
    quiet.mockRestore();
  });
});

describe('a missed arrival', () => {
  it('is asked about once, the morning after check-in day, while the stay lasts', async () => {
    const stay = request({
      status: 'confirmed',
      confirmedAt: SENT.toISOString(),
      listingId: 'family-spare-room',
      checkIn: '2027-01-20',
      checkOut: '2027-01-24',
    });
    await stayStore().insert(stay);
    const tz = 'Europe/Istanbul';
    expect(missedArrival(stay, new Date('2027-01-21T06:59:00Z'), tz)).toBe(false);
    expect(missedArrival(stay, new Date('2027-01-21T07:00:00Z'), tz)).toBe(true);
    expect(missedArrival(stay, new Date('2027-01-23T20:59:00Z'), tz)).toBe(true);
    expect(missedArrival(stay, new Date('2027-01-23T21:00:00Z'), tz)).toBe(false);
    expect(
      missedArrival(
        { ...stay, arrivedAt: '2027-01-20T15:00:00Z' },
        new Date('2027-01-21T08:00:00Z'),
        tz,
      ),
    ).toBe(false);

    await checkMissedArrivals(new Date('2027-01-21T06:00:00Z'));
    expect(await notices(stay)).toHaveLength(0);
    await checkMissedArrivals(new Date('2027-01-21T07:00:00Z'));
    await checkMissedArrivals(new Date('2027-01-21T07:15:00Z'));
    const sent = await notices(stay);
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toContain('did you arrive');
    expect((await logged(stay)).map((e) => e.action)).toEqual(['missedArrival']);
  });
});
