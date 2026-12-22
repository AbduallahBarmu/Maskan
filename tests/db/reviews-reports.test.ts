import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { members } from '@/server/db/sample/members';
import { appeals as sampleAppeals, reports as sampleReports } from '@/server/db/sample/reports';
import { reviews as sampleReviews } from '@/server/db/sample/reviews';
import { fileReport } from '@/server/services/reports';
import { getRatings } from '@/server/services/reviews';
import { reportStore } from '@/server/store/reports';
import { reviewStore } from '@/server/store/reviews';
import type { Review } from '@/types/review';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

const byId = <T extends { id: string }>(list: T[]) =>
  [...list].sort((a, b) => a.id.localeCompare(b.id));

describe('the database review store', () => {
  it('reads each review as the sample data has it', async () => {
    expect(byId(await reviewStore().all())).toEqual(byId(sampleReviews));
  });

  it('saves a new review, its edit, its reply and its deletion', async () => {
    const review: Review = {
      id: 'review-db-test',
      subject: { kind: 'plan', id: 'bursa-autumn' },
      authorId: 'member-aisha',
      aboutId: 'member-sena',
      rating: 4,
      text: 'Good company on the road.',
      createdAt: '2026-12-01T10:00:00.000Z',
    };
    await reviewStore().insert(review);
    expect(await reviewStore().get(review.id)).toEqual(review);

    const changed: Review = {
      ...review,
      rating: 5,
      text: 'Great company on the road.',
      editedAt: '2026-12-01T12:00:00.000Z',
      reply: { text: 'Thank you, Aisha.', at: '2026-12-02T08:00:00.000Z' },
      deleted: true,
    };
    await reviewStore().save(changed);
    expect(await reviewStore().get(review.id)).toEqual(changed);
  });

  it('keeps one review per writer, meeting and woman', async () => {
    const [first] = sampleReviews;
    await expect(reviewStore().insert({ ...first, id: 'review-db-twice' })).rejects.toThrow();
  });

  it('averages published reviews for a listing and for a host', async () => {
    // Sara's stay with Maryam ended on 5 December: she and Maryam can write until the 19th.
    const ratings = await getRatings(new Date('2026-12-12T12:00:00Z'));
    const hatice = ratings.about('member-hatice', 'host');
    expect(hatice).toEqual({ count: 1, average: 4 });
    expect(ratings.about('member-layla', 'guest')).toEqual({ count: 1, average: 5 });
    // Sara's review of Maryam waits for Maryam's: not counted yet.
    expect(ratings.about('member-maryam', 'host')).toEqual({ count: 1, average: 5 });
    // Once the 14 days are over it counts, answered or not.
    const after = await getRatings(new Date('2026-12-20T12:00:00Z'));
    expect(after.about('member-maryam', 'host')).toEqual({ count: 2, average: 5 });
  });
});

describe('the database report store', () => {
  it('reads each report and appeal as the sample data has them', async () => {
    expect(byId(await reportStore().all())).toEqual(byId(sampleReports));
    expect(await reportStore().appeals()).toEqual(sampleAppeals);
  });

  it('numbers new reports after the sample ones, never twice', async () => {
    const numbers = await Promise.all([1, 2, 3].map(() => reportStore().nextNumber()));
    expect(new Set(numbers).size).toBe(3);
    expect(Math.min(...numbers)).toBe(sampleReports.length + 1);
  });

  it('files a report through the service and closes it', async () => {
    const reporter = members.find((m) => m.id === 'member-aisha')!;
    const result = await fileReport(
      reporter,
      { kind: 'general' },
      'other',
      'The map would not load.',
      new Date(),
    );
    expect(result.ok).toBe(true);
    const filed = (await reportStore().all()).find((r) => r.details === 'The map would not load.')!;
    expect(filed).toMatchObject({
      reporterId: 'member-aisha',
      target: { kind: 'general' },
      status: 'open',
      urgent: false,
    });
    expect(filed.subjectId).toBeUndefined();
    expect(result.ok && result.reference).toBe(filed.reference);

    await reportStore().save({ ...filed, status: 'resolved', outcome: 'actionTaken' });
    expect(await reportStore().get(filed.id)).toMatchObject({
      status: 'resolved',
      outcome: 'actionTaken',
    });
  });

  it('saves an appeal and its decision', async () => {
    const appeal = {
      id: 'appeal-db-test',
      memberId: 'member-noor',
      about: 'onHold' as const,
      text: 'I only asked once.',
      at: '2026-12-05T09:00:00.000Z',
    };
    await reportStore().insertAppeal(appeal);
    const decided = {
      ...appeal,
      decision: 'lift' as const,
      decidedBy: 'staff-moderator',
      decidedAt: '2026-12-05T11:00:00.000Z',
    };
    await reportStore().saveAppeal(decided);
    expect((await reportStore().appeals()).find((a) => a.id === appeal.id)).toEqual(decided);
  });
});
