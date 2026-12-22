import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import {
  events as sampleEvents,
  eventsHeldBefore,
  rsvps as sampleRsvps,
} from '@/server/db/sample/events';
import { plans as samplePlans } from '@/server/db/sample/plans';
import { eventStore } from '@/server/store/events';
import { planStore } from '@/server/store/plans';
import type { TravelPlan } from '@/types/plan';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('the database plan store', () => {
  it('reads each plan as the sample data has it, members in order', async () => {
    const all = await planStore().all();
    expect(all.map((p) => p.id).sort()).toEqual(samplePlans.map((p) => p.id).sort());
    for (const want of samplePlans) {
      expect(await planStore().get(want.id), want.id).toEqual(want);
    }
  });

  it('finds the plans she posted or asked to join', async () => {
    const sara = await planStore().forMember('member-sara');
    expect(sara.map((p) => p.id)).toEqual(['casablanca-study']);
  });

  it('saves a new plan, then its changes and members together', async () => {
    const plan: TravelPlan = {
      id: 'plan-db-test',
      posterId: 'member-aisha',
      route: ['Istanbul', 'Trabzon'],
      startDate: '2027-05-01',
      endDate: '2027-05-04',
      purpose: 'tourism',
      transport: 'flight',
      companions: true,
      meetups: false,
      description: 'Tea fields.',
      visibility: 'all',
      places: 2,
      state: 'underReview',
      members: [],
      createdAt: '2026-12-01T10:00:00.000Z',
    };
    await planStore().insert(plan);
    expect(await planStore().get(plan.id)).toEqual(plan);

    const changed: TravelPlan = {
      ...plan,
      places: 3,
      cancelled: true,
      state: 'rejected',
      rejectionReason: 'Not a real trip.',
      rejectedBy: 'staff-moderator',
      members: [
        {
          memberId: 'member-noor',
          status: 'accepted',
          role: 'cohost',
          message: 'Me!',
          requestedAt: '2026-12-02T10:00:00.000Z',
        },
        {
          memberId: 'member-sara',
          status: 'requested',
          role: 'member',
          message: '',
          requestedAt: '2026-12-03T10:00:00.000Z',
        },
      ],
    };
    await planStore().save(changed);
    expect(await planStore().get(plan.id)).toEqual(changed);
  });
});

describe('the database event store', () => {
  it('reads each event and its answers as the sample data has them', async () => {
    for (const want of sampleEvents) {
      expect(await eventStore().get(want.id), want.id).toEqual(want);
      expect(await eventStore().rsvps(want.id), want.id).toEqual(
        sampleRsvps.filter((r) => r.eventId === want.id),
      );
    }
    expect((await eventStore().rsvps()).length).toBe(sampleRsvps.length);
  });

  it('keeps the waitlist order when answers change', async () => {
    const list = await eventStore().rsvps('turkish-circle');
    const sara = list.find((r) => r.memberId === 'member-sara')!;
    sara.status = 'going';
    list.push({
      eventId: 'turkish-circle',
      memberId: 'member-noor',
      status: 'waitlist',
      at: '2026-12-10T09:00:00.000Z',
      askStillComing: true,
    });
    await eventStore().saveRsvps('turkish-circle', list);
    expect(await eventStore().rsvps('turkish-circle')).toEqual(list);
    expect((await eventStore().rsvpsOf('member-noor')).map((r) => r.eventId)).toContain(
      'turkish-circle',
    );
  });

  it('counts no-shows and the events organizers held before', async () => {
    expect(await eventStore().noShows('member-noor')).toBe(0);
    await eventStore().addNoShows(['member-noor', 'member-hatice']);
    await eventStore().addNoShows(['member-noor']);
    expect(await eventStore().noShows('member-noor')).toBe(2);
    expect(await eventStore().noShows('member-hatice')).toBe(1);
    expect(await eventStore().heldBefore('member-hatice')).toBe(eventsHeldBefore['member-hatice']);
    expect(await eventStore().heldBefore('member-noor')).toBe(0);
  });

  it('saves a changed event and forgets a closed account’s answers', async () => {
    const event = (await eventStore().get('food-walk'))!;
    await eventStore().save({ ...event, state: 'cancelled', rejectedBy: 'staff-moderator' });
    expect((await eventStore().get('food-walk'))?.state).toBe('cancelled');
    await eventStore().deleteRsvpsOf('member-sara');
    expect(await eventStore().rsvpsOf('member-sara')).toEqual([]);
  });
});
