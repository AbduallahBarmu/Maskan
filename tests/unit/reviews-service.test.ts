import { describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import {
  deleteReview,
  editReview,
  getListingReviews,
  getReviewsAbout,
  getSlot,
  getSlotsToReview,
  getWrittenReviews,
  replyToReview,
  submitReview,
  summarise,
} from '@/server/services/reviews';

const member = (id: string) => members.find((m) => m.id === id)!;
const layla = member('member-layla');
const zeynep = member('member-zeynep');
const now = new Date();

describe('what she can review', () => {
  it('lists recent stays, plans and events she took part in', async () => {
    const slots = await getSlotsToReview(layla.id, now);
    expect(slots.map((s) => `${s.kind}:${s.subjectId}`).sort()).toEqual([
      'event:tea-morning',
      'plan:izmir-weekend',
      'stay:stay-1001',
    ]);
    expect(slots.find((s) => s.kind === 'event')?.twoWay).toBe(false);
  });

  it('gives the host the same stay to review', async () => {
    const slot = await getSlot(zeynep.id, 'stay', 'stay-1001', layla.id, now);
    expect(slot?.role).toBe('host');
  });
});

describe('writing a review', () => {
  it('hides it until both have written, then shows both', async () => {
    const mine = await submitReview(
      layla,
      'stay',
      'stay-1001',
      zeynep.id,
      { rating: 5, again: true, text: 'A calm home.' },
      now,
    );
    expect(mine.ok).toBe(true);
    expect((await getWrittenReviews(layla.id, now))[0].published).toBe(false);
    expect((await getReviewsAbout(zeynep.id, now)).some((v) => v.authorName === 'Layla')).toBe(
      false,
    );

    await submitReview(
      zeynep,
      'stay',
      'stay-1001',
      layla.id,
      { rating: 5, again: true, text: 'Kind guest.' },
      now,
    );
    expect((await getReviewsAbout(zeynep.id, now)).some((v) => v.authorName === 'Layla')).toBe(
      true,
    );
    expect((await getListingReviews('family-spare-room', now)).length).toBeGreaterThan(0);
  });

  it('refuses a second review and checks the form', async () => {
    const again = await submitReview(
      layla,
      'stay',
      'stay-1001',
      zeynep.id,
      { rating: 4, again: true, text: 'Again' },
      now,
    );
    expect(again).toEqual({ ok: false, reason: 'already' });
    const bad = await submitReview(
      layla,
      'plan',
      'izmir-weekend',
      'member-fatima',
      { rating: null, text: '' },
      now,
    );
    expect(bad.ok === false && bad.reason).toBe('invalid');
  });

  it('cannot review a stay she was not on', async () => {
    const result = await submitReview(
      member('member-noor'),
      'stay',
      'stay-1001',
      zeynep.id,
      { rating: 1, again: false, text: 'Never there' },
      now,
    );
    expect(result).toEqual({ ok: false, reason: 'notFound' });
  });

  it('edits within 48 hours, then locks', async () => {
    const id = (await getWrittenReviews(layla.id, now)).find(
      (v) => v.review.subject.id === 'stay-1001',
    )!.review.id;
    const input = { rating: 4, again: true, text: 'Edited.' };
    expect((await editReview(layla, id, input, now)).ok).toBe(true);
    const later = new Date(now.getTime() + 49 * 3_600_000);
    expect(await editReview(layla, id, input, later)).toEqual({ ok: false, reason: 'locked' });
    expect(await deleteReview(layla, id, later)).toEqual({ ok: false, reason: 'locked' });
  });
});

describe('replies', () => {
  it('lets the reviewed woman reply once, without private details', async () => {
    const about = await getReviewsAbout(layla.id, now);
    const target = about.find((v) => !v.review.reply)!;
    expect(await replyToReview(layla, target.review.id, 'Call +90 555 123 4567', now)).toEqual({
      ok: false,
      reason: 'private',
    });
    expect(await replyToReview(layla, target.review.id, 'Thank you!', now)).toEqual({ ok: true });
    expect(await replyToReview(layla, target.review.id, 'Again', now)).toEqual({
      ok: false,
      reason: 'already',
    });
    expect(await replyToReview(zeynep, target.review.id, 'Not mine', now)).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });
});

describe('deleting', () => {
  it('removes it for everyone, and she cannot write another', async () => {
    const fatima = member('member-fatima');
    const made = await submitReview(
      layla,
      'plan',
      'izmir-weekend',
      fatima.id,
      { rating: 4, text: 'Good company.' },
      now,
    );
    if (!made.ok) throw new Error('not saved');
    expect(await deleteReview(layla, made.id, now)).toEqual({ ok: true });
    expect((await getWrittenReviews(layla.id, now)).some((v) => v.review.id === made.id)).toBe(
      false,
    );
    const again = await submitReview(
      layla,
      'plan',
      'izmir-weekend',
      fatima.id,
      { rating: 4, text: 'Again' },
      now,
    );
    expect(again).toEqual({ ok: false, reason: 'already' });
  });
});

describe('summarise', () => {
  it('averages to one decimal', async () => {
    expect(summarise([])).toEqual({ count: 0, average: null });
    const about = await getReviewsAbout('member-maryam', now);
    const { count, average } = summarise(about);
    expect(count).toBe(about.length);
    expect(average).toBeGreaterThan(0);
  });
});
